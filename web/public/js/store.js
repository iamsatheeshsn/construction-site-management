/* ConstructFlow records on this device. Every entry is saved here first, in the phone's app database (IndexedDB), and waits in a queue.
   Photos and documents are kept here too: what is waiting to be uploaded, and what was opened on this device.
   Syncing sends the queue to the server and fetches what is new. An entry leaves the queue only when the server has confirmed it. */
(function (root) {
  'use strict';
  const DBN = 'cf-records'; const STORES = ['recs', 'queue', 'files', 'log', 'meta', 'held', 'blobs', 'thumbs']; const BATCH = 25; const { FILE_PART } = root.CF_RULES; const KEEP = 200 * 1024 * 1024; // uploaded files kept on the device, so they open without internet
  let idb = null; let mem = fresh(); let epoch = 0; let busy = null; const stuck = {};
  const listeners = []; const say = (e) => listeners.forEach((fn) => fn(e));
  function fresh() { return { recs: {}, queue: [], files: new Map(), held: new Map(), thumbs: new Map(), log: [], meta: { rev: 0, book: '', ready: false, last: 0, device: '' } }; }
  const random = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => '0123456789abcdefghijklmnopqrstuv'[b & 31]).join('');

  function open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open(DBN, 2);
      r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: s === 'recs' ? ['tb', 'id'] : s === 'meta' ? 'k' : 'id' }); };
      r.onsuccess = () => { idb = r.result; idb.onversionchange = () => { idb.close(); idb = null; }; res(); }; r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('blocked'));
    });
  }
  // everything in one transaction: either all of it is on the phone, or nothing
  function write(fn) {
    return new Promise((res, rej) => {
      if (!idb) return rej(new Error('no storage'));
      let tx; try { tx = idb.transaction(STORES, 'readwrite', { durability: 'strict' }); } catch (e) { return rej(e); }
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error('stopped'));
      try { fn((s) => tx.objectStore(s)); } catch (e) { tx.abort(); }
    });
  }
  const all = (s) => new Promise((res, rej) => { const r = idb.transaction(s).objectStore(s).getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  async function load() {
    const [recs, queue, files, log, meta, held, thumbs] = await Promise.all(['recs', 'queue', 'files', 'log', 'meta', 'held', 'thumbs'].map(all)); const next = fresh();
    for (const { tb, rec } of recs) (next.recs[tb] ||= new Map()).set(rec.id, rec);
    next.queue = queue.sort((a, b) => a.n - b.n); for (const f of files) next.files.set(f.id, f.data); for (const h of held) next.held.set(h.id, h); for (const x of thumbs) next.thumbs.set(x.id, x.data); next.log = log;
    for (const m of meta) next.meta[m.k] = m.v;
    mem = next;
  }
  const putMeta = (at, m) => { for (const [k, v] of Object.entries(m)) at('meta').put({ k, v }); };
  // other tabs of the app on this device read the records again
  const tabs = 'BroadcastChannel' in root ? new BroadcastChannel('cf-records') : null;
  if (tabs) tabs.onmessage = () => { if (idb) load().then(() => say({ changed: true })).catch(() => {}); };
  const tell = () => { if (tabs) tabs.postMessage(1); };

  async function start() {
    await open(); await load();
    if (!mem.meta.device) { mem.meta.device = random(16); await write((at) => putMeta(at, { device: mem.meta.device })); }
  }
  // saves one change on this device, together with its photos: [{ id, blob, thumb }]
  async function add(change, files = []) {
    const c = { ...change, id: random(20), n: Math.max(Date.now(), (mem.queue.length ? mem.queue[mem.queue.length - 1].n : 0) + 1) };
    const held = files.map((f) => ({ id: f.id, sent: false, at: Date.now(), size: f.blob.size }));
    mem.queue.push(c); files.forEach((f, i) => { mem.held.set(f.id, held[i]); if (f.thumb) mem.thumbs.set(f.id, f.thumb); });
    try {
      await write((at) => { at('queue').put(c); files.forEach((f, i) => { at('held').put(held[i]); at('blobs').put({ id: f.id, blob: f.blob }); if (f.thumb) at('thumbs').put({ id: f.id, data: f.thumb }); }); });
      tell();
    } catch (e) { mem.queue = mem.queue.filter((x) => x !== c); files.forEach((f) => { mem.held.delete(f.id); mem.thumbs.delete(f.id); }); throw e; }
  }
  // removes entries the server refused, and the later ones that need them
  function needing(id) {
    const gone = new Set([id]); const first = mem.queue.find((c) => c.id === id); if (!first) return [];
    const made = new Set(first.ops.filter((o) => o.add).map((o) => o.id));
    for (const c of mem.queue) if (c.n > first.n && c.ops.some((o) => made.has(o.id) || Object.values(o.data || {}).some((v) => made.has(v) || (Array.isArray(v) && v.some((x) => x && Object.values(x).some((y) => made.has(y))))))) { gone.add(c.id); c.ops.filter((o) => o.add).forEach((o) => made.add(o.id)); }
    return [...gone];
  }
  async function drop(id) {
    const gone = needing(id); const files = mem.queue.filter((c) => gone.includes(c.id)).flatMap((c) => c.ops.filter((o) => o.tb === 'files' && o.add).map((o) => o.id));
    await write((at) => { gone.forEach((x) => at('queue').delete(x)); forget(at, files); });
    mem.queue = mem.queue.filter((c) => !gone.includes(c.id)); tell(); say({ changed: true });
  }

  // ---------- photos and documents ----------
  const forget = (at, ids) => ids.forEach((id) => { for (const s of ['held', 'blobs', 'thumbs']) at(s).delete(id); mem.held.delete(id); mem.thumbs.delete(id); });
  const read = (s, id) => new Promise((res, rej) => { const r = idb.transaction(s).objectStore(s).get(id); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const thumbBlob = (data) => new Blob([Uint8Array.from(atob(data.split(',')[1]), (ch) => ch.charCodeAt(0))], { type: 'image/jpeg' });
  // a photo deleted before it was uploaded is kept, so it can be brought back, but it no longer waits
  const unsent = () => {
    const on = new Set((mem.recs.files || new Map()).keys()); for (const c of mem.queue) for (const o of c.ops) if (o.tb === 'files') { if (o.op === 'del') on.delete(o.id); else on.add(o.id); }
    return [...mem.held.values()].filter((h) => !h.sent && on.has(h.id));
  };
  // 'waiting' = still to be uploaded from here, 'here' = opens without internet, 'server' = is fetched when opened, 'other' = not uploaded yet by the device it was added on
  const fileState = (id) => { const h = mem.held.get(id); const rec = mem.recs.files && mem.recs.files.get(id); return h ? (h.sent ? 'here' : 'waiting') : rec && rec.up ? 'server' : 'other'; };
  let uploading = null;
  function upload(post, raw) {
    if (uploading || !idb) return uploading || Promise.resolve(0);
    const me = epoch; let sent = 0; const tried = new Set();
    const next = () => unsent().find((h) => !h.err && !tried.has(h.id) && !mem.queue.some((c) => c.ops.some((o) => o.tb === 'files' && o.id === h.id)));
    uploading = (async () => {
      for (let h = next(); h && me === epoch; h = next()) {
        tried.add(h.id); const kept = await read('blobs', h.id); if (!kept) continue;
        // the server says which parts it does not have, so after a break only those are sent
        let r = await post(`files/${h.id}`, { check: true });
        if (r.ok && r.missing.length) {
          for (const part of r.missing) { const u = await raw(`files/${h.id}?part=${part}`, part === 'thumb' ? thumbBlob(mem.thumbs.get(h.id)) : kept.blob.slice(part * FILE_PART, (part + 1) * FILE_PART)); if (!u.ok || me !== epoch) { r = u; break; } }
          if (r.ok) r = await post(`files/${h.id}`, { check: true });
        }
        if (me !== epoch) return sent;
        if (r.ok && r.missing && !r.missing.length) { const now = { ...h, sent: true }; await write((at) => at('held').put(now)); mem.held.set(h.id, now); sent++; say({ files: true }); }
        else if (r.status === 400 || r.status === 413) { const now = { ...h, err: r.error }; await write((at) => at('held').put(now)); mem.held.set(h.id, now); say({ files: true }); }
        else if (r.status !== 404) throw new Error('later'); // no signal, or the server is busy: tried again with the next sync
      }
      return sent;
    })().catch(() => -1).then((x) => { uploading = null; if (me === epoch) { if (sent) tell(); tidy(); say({ files: true, failed: x === -1 }); } return x; });
    return uploading;
  }
  // the small pictures of photos added on another device
  let fetching = null;
  function thumbs(raw) {
    if (fetching || !idb) return fetching || Promise.resolve();
    const me = epoch; const list = [...((mem.recs.files || new Map()).values())].filter((f) => f.up && f.mime === 'image/jpeg' && !mem.thumbs.has(f.id)); if (!list.length) return Promise.resolve();
    const got = []; let stop = false;
    const work = async () => { for (let f = list.pop(); f && !stop && me === epoch; f = list.pop()) { const r = await raw(`files/${f.id}?part=thumb`); if (r.ok) got.push({ id: f.id, data: await dataUrl(r.blob) }); else if (r.status !== 404) stop = true; } };
    fetching = Promise.all([work(), work(), work(), work()]).then(async () => {
      if (me !== epoch || !got.length) return; await write((at) => got.forEach((x) => at('thumbs').put(x))); got.forEach((x) => mem.thumbs.set(x.id, x.data)); say({ files: true, pictures: true });
    }).catch(() => {}).then(() => { fetching = null; });
    return fetching;
  }
  const dataUrl = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result.replace(/^data:[^;,]*/, 'data:image/jpeg')); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
  // the photo or document itself: from this device, or fetched and then kept here
  const opening = new Map();
  function file(id, raw) {
    if (!opening.has(id)) opening.set(id, get(id, raw).finally(() => opening.delete(id))); return opening.get(id);
  }
  async function get(id, raw) {
    const me = epoch; const kept = mem.held.has(id) && await read('blobs', id); if (kept) return kept.blob;
    const rec = mem.recs.files && mem.recs.files.get(id); if (!rec || !rec.up) throw new Error('This file has not been uploaded yet from the device it was added on.');
    const parts = []; for (let i = 0; i < Math.ceil(rec.size / FILE_PART); i++) { const r = await raw(`files/${id}?part=${i}`); if (!r.ok) throw new Error(r.offline ? 'This file is not on this device yet. Connect to the internet to open it.' : r.error); parts.push(r.blob); }
    const blob = new Blob(parts, { type: rec.mime }); if (blob.size !== rec.size) throw new Error('The file did not arrive completely.');
    if (me === epoch) { const h = { id, sent: true, at: Date.now(), size: rec.size }; await write((at) => { at('held').put(h); at('blobs').put({ id, blob }); }).then(() => { mem.held.set(id, h); return tidy(); }, () => {}); } // with no room left it still opens
    return blob;
  }
  // uploaded files that were deleted, and the oldest ones above the limit, leave this device. What is not uploaded always stays.
  async function tidy() {
    const recs = mem.recs.files || new Map(); const sent = [...mem.held.values()].filter((h) => h.sent).sort((a, b) => b.at - a.at); let total = 0; const old = [];
    const busyIds = new Set(mem.queue.flatMap((c) => c.ops.map((o) => o.id)));
    for (const h of sent) { total += h.size; if (total > KEEP || (!recs.has(h.id) && !busyIds.has(h.id))) old.push(h.id); }
    const pics = [...mem.thumbs.keys()].filter((id) => !recs.has(id) && !busyIds.has(id) && !(mem.held.get(id) && !mem.held.get(id).sent));
    if (old.length || pics.length) await write((at) => { old.forEach((id) => { at('held').delete(id); at('blobs').delete(id); }); pics.forEach((id) => at('thumbs').delete(id)); }).then(() => { old.forEach((id) => mem.held.delete(id)); pics.forEach((id) => mem.thumbs.delete(id)); }, () => {});
  }
  const retryFiles = async () => { const bad = unsent().filter((h) => h.err).map(({ err, ...h }) => h); if (bad.length) { await write((at) => bad.forEach((h) => at('held').put(h))); bad.forEach((h) => mem.held.set(h.id, h)); } };
  const dropFile = (id) => write((at) => forget(at, [id]));
  const dropOld = (ids) => write((at) => ids.forEach((id) => at('files').delete(id))).then(() => ids.forEach((id) => mem.files.delete(id)));

  async function round(post, me) {
    let sent = mem.queue.filter((c) => !c.err).slice(0, BATCH); let since = mem.meta.rev; let book = mem.meta.book; let startOver = false;
    const recs = new Map(); const log = []; const results = []; let r;
    do {
      r = await post('sync', { device: mem.meta.device, book, since, now: Date.now(), changes: sent.map(({ id, label, at, ops }) => ({ id, label, at, ops })) });
      if (me !== epoch) return null; // logged out meanwhile
      if (!r.ok) throw Object.assign(new Error(r.error || ''), { offline: r.offline });
      if (r.fresh) { startOver = true; recs.clear(); log.length = 0; }
      results.push(...r.results); sent = []; since = r.rev; book = r.book; log.push(...r.log);
      for (const [tb, rows] of Object.entries(r.recs)) for (const x of rows) recs.set(`${tb}/${x.id}`, { tb, rec: x });
    } while (r.more);

    const done = new Set(); const bad = new Map(); let later = false;
    for (const x of results) {
      if (x.ok) done.add(x.id);
      else if (x.later && (stuck[x.id] = (stuck[x.id] || 0) + 1) < 3) later = true; // tried again soon; after three times it no longer holds up the rest
      else bad.set(x.id, x.error);
    }
    const queue = mem.queue.filter((c) => !done.has(c.id)).map((c) => (bad.has(c.id) ? { ...c, err: bad.get(c.id) } : c));
    const meta = { rev: since, book, ready: true, last: Date.now(), ...(typeof r.backup === 'number' ? { backup: r.backup } : {}) };
    // the confirmed entries leave the queue in the same step that stores the server's copy of them
    await write((at) => {
      if (me !== epoch) throw new Error('logged out');
      if (startOver) { at('recs').clear(); at('log').clear(); }
      for (const { tb, rec } of recs.values()) { if (rec.gone) at('recs').delete([tb, rec.id]); else at('recs').put({ tb, id: rec.id, rec }); }
      log.forEach((e) => at('log').put(e)); done.forEach((id) => at('queue').delete(id)); queue.forEach((c) => { if (bad.has(c.id)) at('queue').put(c); });
      putMeta(at, meta);
    });
    if (me !== epoch) return null;
    if (startOver) { mem.recs = {}; mem.log = []; }
    for (const { tb, rec } of recs.values()) { const m = (mem.recs[tb] ||= new Map()); if (rec.gone) m.delete(rec.id); else m.set(rec.id, rec); }
    const known = new Set(mem.log.map((e) => e.id)); mem.log.push(...log.filter((e) => !known.has(e.id)));
    mem.queue = mem.queue.filter((c) => !done.has(c.id)).map((c) => (bad.has(c.id) ? { ...c, err: bad.get(c.id) } : c)); Object.assign(mem.meta, meta); tell();
    return { sent: done.size, refused: bad.size, unused: results.filter((x) => x.unused).length, changed: startOver || recs.size > 0 || log.length > 0 || done.size > 0 || bad.size > 0, later, again: !later && mem.queue.some((c) => !c.err) };
  }
  // one sync at a time. Returns what happened, or { failed } when the server could not be reached.
  function sync(post, { retry = false } = {}) {
    if (busy) return busy;
    if (!idb) return Promise.resolve({ failed: true });
    if (retry) { mem.queue = mem.queue.map(({ err, ...c }) => c); for (const k of Object.keys(stuck)) delete stuck[k]; }
    const me = epoch; const total = { sent: 0, refused: 0, unused: 0, changed: retry };
    busy = (async () => {
      try {
        for (;;) {
          const r = await round(post, me); if (!r) return { ...total, failed: true };
          for (const k of ['sent', 'refused', 'unused']) total[k] += r[k]; total.changed ||= r.changed;
          if (r.later) return { ...total, failed: true }; if (!r.again) return total;
        }
      } catch (e) { return { ...total, failed: true, offline: !!e.offline }; }
    })().then((x) => { busy = null; if (me === epoch) say({ synced: true, ...x }); return x; });
    say({ syncing: true }); return busy;
  }
  // removes every record from this device
  async function wipe() {
    epoch++; busy = null; const { device } = mem.meta; mem = fresh(); mem.meta.device = device;
    await write((at) => { STORES.forEach((s) => at(s).clear()); putMeta(at, { device }); }).catch(() => {}); tell();
  }

  root.STORE = {
    start, add, drop, needing, sync, wipe, random, upload, thumbs, file, fileState, retryFiles, dropFile, dropOld,
    on: (fn) => listeners.push(fn),
    get recs() { return mem.recs; }, get queue() { return mem.queue; }, get oldPhotos() { return mem.files; }, get pictures() { return mem.thumbs; }, get unsent() { return unsent(); }, get log() { return mem.log; }, get meta() { return mem.meta; },
    get syncing() { return !!busy; }, get works() { return !!idb; },
  };
})(window);
