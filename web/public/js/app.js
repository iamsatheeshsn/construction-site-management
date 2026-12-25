/* ConstructFlow – the app's screens. Records are kept on the device and synced by js/store.js. */
(function () {
  'use strict';
  const { icon, house, logo, avatar, splashPhoto, face, skyline, statusBar } = window.GFX;
  const t = window.I18N.t;
  const S = window.STORE;
  // the budget categories and materials to choose from. A material's rate starts as the last one paid for it.
  const LIST = { categories: [], materials: [], rateOn: (id, date) => { const last = db.materialReceipts.filter((m) => m.items[0].mat === id && m.items[0].rate && m.date <= date).pop(); return last ? last.items[0].rate : (mat(id) || {}).rate || ''; } };
  const CAT_COLORS = ['#0EA5E9', '#F97316', '#84CC16', '#A855F7', '#EF4444', '#14B8A6', '#EAB308', '#6366F1'];
  const dayNow = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  let TODAY = dayNow();
  const app = document.getElementById('app');

  // ================= utilities =================
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const pad = (n) => String(n).padStart(2, '0');
  const inr = (n) => (n < 0 ? '−' : '') + '₹' + Math.abs(Math.round(n)).toLocaleString('en-IN');
  const inrK = (n) => {
    const a = Math.abs(n); const s = n < 0 ? '−' : '';
    if (a >= 1e7) return s + '₹' + (a / 1e7).toFixed(2) + 'Cr';
    if (a >= 1e5) return s + '₹' + (a / 1e5).toFixed(2) + 'L';
    return inr(n);
  };
  const num = (n, d = 2) => Number(n).toLocaleString('en-IN', { maximumFractionDigits: d });
  const qtyFmt = (q, unit) => (unit === 'kg' && q >= 1000 ? num(q / 1000) + ' Ton' : num(q) + ' ' + unit);
  const dFmt = (s) => (s ? `${pad(+s.slice(8, 10))} ${MONTHS[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}` : '—');
  const dShort = (s) => `${+s.slice(8, 10)} ${MONTHS[+s.slice(5, 7) - 1]}`;
  const mLabel = (k) => `${MONTHS[+k.slice(5, 7) - 1]} ${k.slice(2, 4)}`;
  const sum = (arr, f) => arr.reduce((s, x) => s + (f ? f(x) : x), 0);
  const DAY = 86400000;
  const D = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const addDays = (s, n) => new Date(D(s) + n * DAY).toISOString().slice(0, 10);
  const monthsBetween = (a, b) => { const out = []; let y = +a.slice(0, 4), m = +a.slice(5, 7); const ey = +b.slice(0, 4), em = +b.slice(5, 7); while (y < ey || (y === ey && m <= em)) { out.push(`${y}-${pad(m)}`); m++; if (m > 12) { m = 1; y++; } } return out; };
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

  // ================= records: what the server confirmed, plus the entries still waiting on this device =================
  const TABLES = ['projects', 'workers', 'suppliers', 'people', 'materialReceipts', 'attendance', 'payments', 'adjustments', 'receipts', 'assignments', 'files'];
  const NO_SUP = { id: 'none', name: 'Supplier not specified', deals: '' };
  let db; let ver = 0; const memo = new Map(); let ops = []; let shots = []; let lastSave = Promise.resolve();
  let prefs = { lang: 'en', offline: false }; try { Object.assign(prefs, JSON.parse(localStorage.getItem('cf-prefs'))); } catch (e) { /* first time */ }
  const savePrefs = () => { try { localStorage.setItem('cf-prefs', JSON.stringify(prefs)); } catch (e) { /* only for this visit */ } };
  const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a._ts || 0) - (b._ts || 0));
  function buildDb() {
    const all = {}; for (const tb of TABLES.concat('categories', 'materials')) all[tb] = new Map([...(S.recs[tb] || new Map())].map(([id, x]) => [id, { ...x }]));
    for (const c of S.queue) for (const o of c.ops) {
      if (o.op === 'back') { for (const e of S.log) if (e.change === o.id && e.action === 'delete' && !all[e.tb].has(e.rec)) all[e.tb].set(e.rec, { ...e.before, id: e.rec }); continue; }
      const had = all[o.tb].get(o.id);
      if (o.op === 'del') all[o.tb].delete(o.id); else if (o.add) all[o.tb].set(o.id, { ...o.data, id: o.id, _ts: c.at }); else if (had) Object.assign(had, o.data);
    }
    for (const tb of ['payments', 'materialReceipts']) for (const x of all[tb].values()) if (x.bill && all.files.has(x.bill)) x.attachment = `file:${x.bill}`;
    for (const w of all.workers.values()) if (w.pic && all.files.has(w.pic)) w.photo = `file:${w.pic}`;
    db = {}; for (const tb of TABLES) db[tb] = [...all[tb].values()];
    LIST.categories = [...all.categories.values()].sort((a, b) => (a.pos ?? 1e6) - (b.pos ?? 1e6)); LIST.materials = [...all.materials.values()];
    db.projectBudgets = Object.fromEntries(db.projects.map((p) => [p.id, { ...(p.budgets || {}) }]));
    for (const p of db.payments) { p.common = p.kind === 'expense' || p.kind === 'wages' || !!p.opening; if (p.kind === 'expense') delete p.funding; } // expenses use the common project fund
    for (const tb of ['materialReceipts', 'attendance', 'payments', 'adjustments', 'receipts']) db[tb].sort(byDate);
    if (db.materialReceipts.some((x) => x.sid === NO_SUP.id)) db.suppliers.push({ ...NO_SUP }); // unpaid purchases with no supplier still count as dues
    ver++; memo.clear();
  }
  const M = (key, fn) => { if (memo.has(key)) return memo.get(key); const v = fn(); memo.set(key, v); return v; };
  const newId = (p) => p + S.random(11);
  const dayId = (p, date, ...ids) => p + ids.join('') + date.replace(/-/g, ''); // the same on every device, so one day's wages can only be one entry
  const same = (a, b) => (a ?? '') === (b ?? '') || JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  // A photo in a form is 'file:ID' when it is already saved, or the picture itself when it is new. A new one becomes a record of its own, saved with the entry.
  const taken = new Map(); // size and small picture of the photos chosen in the open forms
  const fileId = (v) => (v && v.startsWith('file:') ? v.slice(5) : '');
  const picture = (v) => (fileId(v) ? S.pictures.get(fileId(v)) || '' : v || '');
  const fileImg = (v, cls, alt) => `<img class="${cls}" ${fileId(v) ? `data-file="${fileId(v)}"` : ''} src="${picture(v) || NO_PIC}" alt="${esc(alt)}">`;
  const NO_PIC = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 4 3%22%3E%3Crect width=%224%22 height=%223%22 fill=%22%23DDEBE3%22/%3E%3C/svg%3E';
  function addFile(kind, pid, x) { const id = x.id || newId('F'); ops.push({ tb: 'files', id, op: 'set', add: true, data: { kind, pid, doc: x.doc, name: (x.name || 'Photo').slice(0, 200), mime: x.mime || 'image/jpeg', size: x.blob.size, w: x.w || undefined, h: x.h || undefined, date: x.date || TODAY } }); shots.push({ id, blob: x.blob, thumb: x.thumb }); return id; }
  function withPhoto(tb, id, rec) {
    const data = {}; const old = (db[tb] || []).find((x) => x.id === id) || {};
    for (const [k, v] of Object.entries(rec)) {
      if (k !== 'attachment' && k !== 'photo') { if (!['id', '_ts', 'rev', 'common'].includes(k)) data[k] = v === undefined ? null : v; continue; }
      const to = k === 'photo' ? 'pic' : 'bill'; const was = fileId(old[k]) || null;
      data[to] = !v ? null : fileId(v) || addFile(k === 'photo' ? 'portrait' : 'bill', rec.pid || old.pid, { ...taken.get(v), name: k === 'photo' ? `Photo – ${rec.name || old.name}` : 'Bill photo', date: rec.date || old.date });
      if (was && was !== data[to]) ops.push({ tb: 'files', id: was, op: 'del', base: revOf('files', was) });
    }
    return data;
  }
  function addRec(tb, rec) { ops.push({ tb, id: rec.id, op: 'set', add: true, data: withPhoto(tb, rec.id, rec), base: revOf(tb, rec.id) }); return rec; }
  const revOf = (tb, id) => ((S.recs[tb] && S.recs[tb].get(id)) || {}).rev || 0;
  function editRec(tb, id, fields, whole) { // sends only what is different
    const old = db[tb].find((x) => x.id === id) || {}; const data = withPhoto(tb, id, fields); if (!whole) for (const k of Object.keys(data)) if (same(data[k], old[k])) delete data[k];
    if (Object.keys(data).length) ops.push({ tb, id, op: 'set', data, base: revOf(tb, id) });
  }
  const delRec = (tb, id) => { ops.push({ tb, id, op: 'del', base: revOf(tb, id) }); const x = (db[tb] || []).find((y) => y.id === id); if (x && fileId(x.attachment)) delRec('files', x.bill); }; // the bill photo goes with its entry
  // saves everything since the last commit as one change: the server takes all of it or none of it
  function commit(label) {
    const list = ops; const files = shots; ops = []; shots = []; if (!list.length) { lastSave = Promise.resolve(); return; }
    const recs = {};
    for (const o of list) if (o.op === 'set') {
      const k = o.tb + o.id; const rec = recs[k] = { ...(o.add ? {} : recs[k] || (db[o.tb] || []).find((x) => x.id === o.id)), ...o.data };
      const bad = window.CF_RULES.checkRecord(o.tb, rec, TODAY); if (bad) throw Object.assign(new Error(bad.msg), { field: bad.field || '_' });
    }
    lastSave = S.add({ label: label.slice(0, 300), at: Date.now(), ops: list }, files); buildDb();
    lastSave.then(() => scheduleSync(), () => { buildDb(); toast(t('Not saved. This device has no space left for new entries.'), false); });
  }
  const waiting = () => M('waiting', () => new Set(S.queue.flatMap((c) => c.ops.map((o) => o.id))));
  const isPending = (id) => waiting().has(id);
  const refused = () => S.queue.filter((c) => c.err);

  // ---------- sync ----------
  let syncTimer = null; let fails = 0; let upFails = 0;
  const isOnline = () => navigator.onLine && !prefs.offline;
  const canSync = () => S.works && isOnline() && !!window.AUTH.account() && !window.AUTH.account().ended;
  function scheduleSync(ms = 300) { clearTimeout(syncTimer); if (canSync()) syncTimer = setTimeout(doSync, ms); }
  const { api, raw } = window.AUTH;
  function doSync(opt) { clearTimeout(syncTimer); if (canSync()) S.sync(api, opt).then((r) => { if (!r.failed) return moveOldPhotos(); }).then(() => { if (canSync()) { S.upload(api, raw); S.thumbs(raw); } }); }
  // photos and documents that an earlier version kept only on this device become normal records
  let moving = false;
  async function moveOldPhotos() {
    if (moving || !S.meta.ready || ops.length) return; moving = true;
    try {
      const old = [...S.oldPhotos]; const docs = (await DOCS.old()).filter((d) => proj(d.pid) && d.blob); const ids = []; const news = new Map();
      for (const [id, data] of old) { try { news.set(id, { data, ...(await DOCS.fromData(data)) }); } catch (e) { /* not a readable picture: stays where it is */ } }
      if (!news.size && !docs.length) return;
      for (const [id, x] of news) { const tb = ['payments', 'materialReceipts', 'workers'].find((k) => db[k].some((y) => y.id === id)); if (!tb) continue; const rec = db[tb].find((y) => y.id === id); const k = tb === 'workers' ? 'photo' : 'attachment'; ids.push(id); if (!rec[k]) { taken.set(x.data, x); editRec(tb, id, { [k]: x.data }); } }
      for (const d of docs) if (!db.files.some((f) => f.id === d.id)) addFile(d.kind === 'photo' ? 'photo' : 'document', d.pid, { ...d, doc: d.kind === 'photo' ? undefined : d.kind });
      commit('Photos and documents from this device'); await lastSave; await S.dropOld(ids); await DOCS.removeOld(docs.map((d) => d.id)); render({ keepScroll: true });
    } catch (e) { ops = []; shots = []; } finally { moving = false; }
  }
  const waitingAll = () => S.queue.length + S.unsent.length; // entries, photos and documents not on the server yet
  S.on((e) => {
    if (e.files) { if (e.failed) scheduleSync(Math.min(60, 4 * 2 ** upFails++) * 1000); else upFails = 0; if (e.pictures || route().name === 'settings' || !waitingAll()) render({ keepScroll: true }); else refreshSyncChip(); return; }
    if (e.syncing) { if (S.queue.length || !S.meta.ready) refreshSyncChip(); return; }
    if (e.changed) buildDb();
    if (e.synced) {
      if (e.failed) scheduleSync(Math.min(60, 4 * 2 ** fails++) * 1000); else fails = 0;
      if (e.refused) toast(t('Some entries were not accepted by the server. See Settings.'), false);
      else if (e.unused) toast(t('A later change from another device was kept. See Recent Activity.'));
      else if (e.sent) toast(t('Saved on the server'));
    }
    if (e.changed || (e.synced && (firstLoad || route().name === 'settings'))) render({ keepScroll: true }); else refreshSyncChip();
  });
  window.addEventListener('online', () => { fails = 0; render({ keepScroll: true }); scheduleSync(); });
  window.addEventListener('offline', () => render({ keepScroll: true }));
  setInterval(() => { if (document.visibilityState !== 'visible') return; if (dayNow() !== TODAY && !app.querySelector('form')) render({ keepScroll: true }); doSync(); }, 45000); // what was entered on the other device

  // ================= lookups =================
  const proj = (id) => db.projects.find((p) => p.id === id);
  const person = (id) => db.people.find((p) => p.id === id) || { id, name: 'Unknown', role: '' };
  const supplier = (id) => db.suppliers.find((s) => s.id === id) || { id, name: 'Unknown supplier' };
  const worker = (id) => db.workers.find((w) => w.id === id) || { id, name: 'Unknown', trade: '', wage: 0 };
  const mat = (id) => LIST.materials.find((m) => m.id === id) || { id, name: t('Dues before the app'), short: t('Dues before the app'), group: 'Other', unit: '' };
  const cat = (id) => LIST.categories.find((c) => c.id === id) || { id, en: id, ml: id, color: '#888' };
  const catName = (id) => (window.I18N.getLang() === 'ml' ? cat(id).ml : cat(id).en);
  const firstPid = () => (activeProjects()[0] || db.projects[0] || { id: '' }).id;
  const pickSite = (k, first) => { if (!proj(ui[k])) ui[k] = ((first && db.projects.find(first)) || { id: firstPid() }).id; return ui[k]; };
  const ownerId = () => (db.people.find((p) => p.role === 'Owner') || {}).id || '';
  // site status: label and colour class (green completed, yellow on going, red stopped)
  const siteState = (p) => (p.status === 'completed' ? ['Completed', 'done'] : p.status === 'stopped' ? ['Stopped', 'stop'] : ['On Going', 'act']);
  const siteIcon = (p, size) => `<span class="hs-ic st-${siteState(p)[1]}">${icon({ act: 'crane', stop: 'pause', done: 'houseCheck' }[siteState(p)[1]], size)}</span>`; // a different icon and colour for each status

  // ================= calculations: the shared money rules (js/rules.js), also used by the server =================
  const { inRange, rk, splitBudget, fundShortfall, materialAmount, normPhone, isGstin } = window.CF_RULES;
  const { activeProjects, openProjects, siteProgress, byP, costs, cashOut, fundsIn, supplierStats, receiptDue, workerLedger, personFunds, projectPeople,
    wageTotals, supplierDueForProject, projectStats, pnl, portfolio, currentSite, crewOn, attOn, dayEntry, dayCrew, oldWage, wageCrew, wageDays } = window.CF_RULES.create(() => ({ db, categories: LIST.categories, today: TODAY }), M);
  const payPill = (r) => { const d = receiptDue(r); return d <= 0 ? `<span class="spill ok">${t('Paid')}</span>` : d < r.amount ? `<span class="spill part">${t('Part paid')}</span>` : `<span class="spill due">${t('Unpaid')}</span>`; };
  const nWorkers = (n) => `${n} ${n === 1 ? t('worker') : t('workers')}`;
  // g: now = needs attention, due = payments due, info = updates. body is a function so it follows the current language.
  const atTime = (ms) => new Date(ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  function notifications() {
    const late = S.queue.filter((c) => !c.err && Date.now() - c.at > 2 * 864e5).length; const bad = refused().length + S.unsent.filter((h) => h.err).length; const bk = S.meta.backup;
    return M(`notes:${late}:${bad}:${bk}:${S.meta.last > (bk || 0) + 2 * 864e5}`, () => {
      const out = [];
      if (bad) out.push({ g: 'now', icon: 'alert', tone: 'red', kind: 'Not accepted by the server', who: 'Entries on this device', val: String(bad), body: () => '', go: '#/settings' });
      if (late) out.push({ g: 'now', icon: 'cloudOff', tone: 'orange', kind: 'Waiting for more than 2 days', who: 'Entries on this device', val: String(late), body: () => '', go: '#/settings' });
      // judged at the last sync, so a phone that was offline for days does not blame the backup
      if (bk !== undefined && S.meta.last - bk > 2 * 864e5 && db.projects.some((p) => S.meta.last - p._ts > 2 * 864e5)) out.push({ g: 'now', icon: 'cloudOff', tone: 'red', kind: 'No backup for more than 2 days', who: 'Backup', body: () => (bk ? `${t('Last backup')} ${atTime(bk)}` : ''), go: '#/backup' });
      for (const p of openProjects()) {
        const s = projectStats(p.id); const spent = () => `${t('Spent')} ${inrK(s.cost)} / ${inrK(p.budget)}`; const budget = `#/site/${p.id}/budget`;
        if (s.over) out.push({ g: 'now', icon: 'alert', tone: 'red', kind: 'Over budget', who: p.name, val: `+${inr(-s.remaining)}`, body: spent, bar: 100, go: budget });
        else if (s.used >= 90) out.push({ g: 'now', icon: 'alert', tone: 'orange', kind: 'Budget almost used', who: p.name, val: `${s.used}%`, body: spent, bar: s.used, go: budget });
        const marked = byP('attendance', p.id).some((a) => a.date === TODAY);
        if (p.status === 'active' && !marked && crewOn(p.id, TODAY).length) out.push({ g: 'now', icon: 'clock', tone: 'orange', kind: 'Wages not entered', who: p.name, body: () => `${t('Today')} · ${nWorkers(crewOn(p.id, TODAY).length)}`, go: `#/wages?site=${p.id}`, btn: ['Enter Wages', `#/wages?site=${p.id}`, 'Enter'] });
        if (s.available < 150000 && p.start <= TODAY) out.push({ g: 'now', icon: 'wallet', tone: 'red', kind: 'Low funds', who: p.name, val: inr(s.available), body: () => t('Available for this site'), go: `#/site/${p.id}/funds`, btn: ['Receive Funds', `#/new/receipt?site=${p.id}`, 'Add'] });
      }
      const dues = db.suppliers.map((sp) => ({ sp, due: sum(db.projects, (p) => supplierStats(sp.id, p.id).due) })).filter((x) => x.due > 50000).sort((a, b) => b.due - a.due);
      for (const { sp, due } of dues) out.push({ g: 'due', icon: 'truck', tone: 'sky', kind: 'Supplier payment due', who: sp.name, val: inr(due), body: () => '', go: `#/supplier/${sp.id}`, btn: ['Pay Supplier', `#/new/supplier-payment?supplier=${sp.id}`, 'Pay now'] });
      const wd = sum(openProjects(), (p) => projectStats(p.id).wageDue);
      if (wd > 0) out.push({ g: 'due', icon: 'users', tone: 'purple', kind: 'Wages due', who: 'All sites', val: inr(wd), body: () => t('Settled on Saturday'), go: '#/workers' });
      for (const p of db.projects.filter((x) => x.status === 'completed' && x.actualEnd >= addDays(TODAY, -30))) { const r = pnl(p.id); out.push({ g: 'info', icon: 'trophy', tone: r.profit < 0 ? 'red' : 'green', kind: 'Final P&L ready', who: p.name, val: inr(Math.abs(r.profit)), good: r.profit >= 0, body: () => `${t(r.profit < 0 ? 'Loss' : 'Profit')}`, go: `#/site/${p.id}/pnl` }); }
      return out;
    });
  }

  const openItem = (x, sub, sign = -1) => ({ date: x.date, ts: x._ts, id: x.id, icon: 'clock', tone: 'orange', title: 'Opening figures', sub, amount: sign * x.amount, pid: x.pid, go: `#/opening/${x.pid}` });
  function activity(pid, limit = 6) {
    const items = [];
    for (const m of byP('materialReceipts', pid)) {
      const it = m.items[0]; const mt = mat(it.mat); if (m.opening) { items.push(openItem(m, supplier(m.sid).name)); continue; }
      items.push({ date: m.date, ts: m._ts, id: m.id, icon: 'cart', tone: 'green', title: 'Material Purchase', sub: [mt.short, it.qty ? qtyFmt(it.qty, it.unit) : ''].filter(Boolean).join(' - '), amount: -m.amount, pid: m.pid, act: 'mr-detail' });
    }
    for (const r of byP('receipts', pid)) items.push(r.opening ? openItem(r, person(r.person).name, 1) : { date: r.date, ts: r._ts, id: r.id, icon: 'rupee', tone: 'blue', title: r.type === 'revenue' ? 'Client Payment' : 'Funds Received', sub: `${person(r.person).name}`, amount: r.amount, pid: r.pid, act: 'rc-detail' });
    const wages = {};
    for (const p of byP('payments', pid)) {
      if (p.opening) { items.push(openItem(p, p.wid ? worker(p.wid).name : catName(p.cat))); continue; }
      if (p.kind === 'salary') { const k = p.pid + p.date; (wages[k] ||= { date: p.date, ts: p._ts, pid: p.pid, n: 0, amount: 0, id: p.id }); wages[k].n++; wages[k].amount += p.amount; continue; }
      if (p.kind === 'wages') { items.push({ date: p.date, ts: p._ts, id: p.id, icon: 'users', tone: 'purple', title: 'Daily Wages', sub: nWorkers(dayCrew(p).length), amount: -p.amount, pid: p.pid, go: `#/payment/${p.id}` }); continue; }
      const title = p.kind === 'supplier' ? 'Supplier Payment' : p.kind === 'advance' ? 'Salary Advance' : catName(p.cat);
      const sub = p.kind === 'supplier' ? supplier(p.sid).name : p.kind === 'advance' ? worker(p.wid).name : p.desc;
      items.push({ date: p.date, ts: p._ts, id: p.id, icon: p.kind === 'supplier' ? 'truck' : p.kind === 'advance' ? 'user' : p.cat === 'transport' ? 'truck' : 'receipt', tone: 'orange', title, sub, amount: -p.amount, pid: p.pid, go: `#/payment/${p.id}` });
    }
    for (const w of Object.values(wages)) items.push({ date: w.date, ts: w.ts, id: w.id, icon: 'users', tone: 'purple', title: 'Weekly Wages', sub: `${w.n} worker${w.n > 1 ? 's' : ''} paid`, amount: -w.amount, pid: w.pid, go: `#/site/${w.pid}/labour` });
    items.sort((a, b) => (a.date > b.date ? -1 : a.date < b.date ? 1 : (b.ts || 0) - (a.ts || 0)));
    return items.slice(0, limit);
  }

  // ================= UI state & routing =================
  const ui = {
    sitesTab: 'active', matGroup: 'All', matSite: '', matQuery: '', matSearch: false, matLimit: 30, matPick: '',
    finPeriod: 'month', finFrom: TODAY.slice(0, 8) + '01', finTo: TODAY, finSite: '', fundsSite: '', fundsPay: null,
    workersSite: '', workersQuery: '', reportTab: 'site', rp: 'all', rFrom: '', rTo: '', reportSite: '', pnlSite: '', actTab: 'entries', expFilter: 'all', expLimit: 25,
    expPeriod: 'month', expSite: '', workerTab: 'att', workerMonth: TODAY.slice(0, 7), supTab: 'ledger', actLimit: 40,
  };
  function route() {
    const h = location.hash.replace(/^#\/?/, '');
    const [path, qs] = h.split('?');
    const parts = path.split('/').filter(Boolean);
    const q = Object.fromEntries(new URLSearchParams(qs || ''));
    return { name: parts[0] || 'splash', parts, q };
  }
  // in-app history depth, so Back never leaves the app
  let depth = 0; let goingBack = false; let replacing = false;
  const go = (h) => { if (location.hash === h) render(); else location.hash = h; };
  const replaceTo = (h) => { replacing = true; location.replace(h); };
  const back = () => { if (depth > 0) { goingBack = true; history.back(); } else replaceTo(/^#\/new\/material/.test(location.hash) ? '#/materials' : '#/home'); };
  // Add Material sits on top of the materials list (the site's own list when opened from a site), so Save, Cancel and Back all return there
  function openEntry(h) {
    const r = route(); const m = h.match(/^#\/new\/(material|expense)(\?.*)?$/); if (!m) return go(h);
    if (!/site=/.test(h)) { const pid = r.name === 'site' ? r.parts[1] : r.name === 'materials' && m[1] === 'material' ? ui.matSite : ''; if (pid) h += `${m[2] ? '&' : '?'}site=${pid}`; }
    if (m[1] === 'material') {
      if (r.name === 'site') history.replaceState(null, '', `#/site/${r.parts[1]}/materials`);
      else if (r.name !== 'materials' && !['splash', 'login'].includes(r.name)) { ui.matSite = (h.match(/site=(\w+)/) || [])[1] || ''; history.pushState(null, '', '#/materials'); depth++; }
    }
    go(h);
  }

  // hidden for now (kept in the code): Excel downloads, the More tab in the bottom bar, the Home menu button
  const SHOW_EXCEL = false; const SHOW_MORE = false; const SHOW_MENU = true;
  // ================= small components =================
  const navItem = (go, ic, label, active) => `<button class="nav-it${active ? ' on' : ''}" data-go="${go}">${icon(ic, 22)}<span>${t(label)}</span></button>`;
  function bottomNav(active) {
    return `<nav class="bnav${active === 'home' ? ' dark' : ''}" aria-label="Main">${navItem('#/home', 'home', 'Home', active === 'home')}${navItem('#/sites', 'sites', 'Sites', active === 'sites')}
      <button class="fab" data-act="fab" aria-label="Add new entry">${icon('plus', 28)}</button>
      ${navItem('#/reports', 'reports', 'Reports', active === 'reports')}${SHOW_MORE ? navItem('#/more', 'more', 'More', active === 'more') : `<button class="nav-it" data-act="wages-pick">${icon('users', 22)}<span>${t('Wages')}</span></button>`}</nav>`;
  }
  function syncChip() {
    const n = waitingAll(); const bad = refused().length + S.unsent.filter((h) => h.err).length;
    if (bad) return `<button class="sync-chip bad" data-go="#/settings">${icon('alert', 16)}<span>${bad} ${t('not accepted')}</span></button>`;
    if (S.syncing && n) return `<button class="sync-chip" data-go="#/settings">${icon('refresh', 16, 'spin')}<span>${t('Syncing')}</span></button>`;
    if (!isOnline()) return `<button class="sync-chip off" data-go="#/settings">${icon('cloudOff', 16)}<span>${t('Offline')}${n ? ' · ' + n : ''}</span></button>`;
    if (n) return `<button class="sync-chip" data-go="#/settings">${icon('cloud', 16)}<span>${n} ${t('waiting')}</span></button>`;
    return '';
  }
  function refreshSyncChip() { document.querySelectorAll('[data-syncslot]').forEach((el) => { el.innerHTML = syncChip(); }); }
  function topbar(title, { backBtn = true, actions = '', sub = '', lead = '' } = {}) {
    return `<header class="hdr"><div class="tb">${backBtn ? `<button class="icon-btn w" data-act="back" aria-label="Back">${icon('back')}</button>` : lead ? `<span class="tb-lead">${icon(lead, 24)}</span>` : ''}
      <div class="tb-title"><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="tb-actions"><span data-syncslot>${syncChip()}</span>${actions}</div></div></header>`;
  }
  const chips = (act, items, cur, extra = '') => `<div class="chips" role="tablist">${items.map(([v, l]) => `<button role="tab" aria-selected="${v === cur}" class="chip${v === cur ? ' on' : ''}" data-act="${act}" data-v="${esc(v)}" ${extra}>${esc(l)}</button>`).join('')}</div>`;
  const ring = (p, size = 64, stroke = 7, color = '#4CC21F', track = 'rgba(255,255,255,.18)', label = true, textColor = '#fff') => {
    const r = (size - stroke) / 2; const c = 2 * Math.PI * r; const off = c * (1 - Math.min(100, p) / 100);
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${p}%"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${track}" stroke-width="${stroke}"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${off}" transform="rotate(-90 ${size / 2} ${size / 2})"/>${label ? `<text x="50%" y="50%" dominant-baseline="central" text-anchor="middle" font-size="${size * 0.27}" font-weight="700" fill="${textColor}">${p}%</text>` : ''}</svg>`;
  };
  const bar = (p, color = '', thin = false) => `<div class="bar${thin ? ' thin' : ''}"><i style="width:${Math.max(0, Math.min(100, p))}%;${color ? `background:${color}` : ''}"></i></div>`;
  const pendingTag = (id) => (isPending(id) ? `<span class="tag pend">${icon('cloudOff', 12)}${t('Pending sync')}</span>` : '');
  const empty = (msg, ic = 'box') => `<div class="empty">${icon(ic, 32)}<p>${msg}</p></div>`;
  const sectionHead = (title, link = '') => `<div class="sec-h"><h2>${title}</h2>${link}</div>`;
  const kv = (rows) => `<dl class="kv">${rows.filter(Boolean).map(([k, v, cls]) => `<div class="${cls || ''}"><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  const siteOptions = (withAll, onlyActive = false) => (withAll ? [['', 'All sites']] : []).concat((onlyActive ? activeProjects() : db.projects).map((p) => [p.id, p.name]));
  const sel = (name, opts, val, attrs = '') => `<select name="${name}" ${attrs}>${opts.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(val) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  const field = (label, control, hint = '', cls = '') => `<label class="field ${cls}"><span class="lbl">${label}</span>${control}${hint ? `<span class="hint">${hint}</span>` : ''}</label>`;
  const MAX = { name: 120, location: 160, address: 300, invoice: 60, vehicle: 30, ref: 120, deals: 200, paidToInfo: 300, desc: 300, contact: 120, from: 120, place: 120 };
  const inp = (name, type, val = '', attrs = '') => `<input name="${name}" type="${type}" value="${esc(val)}" ${type === 'text' && MAX[name] && !/maxlength/.test(attrs) ? `maxlength="${MAX[name]}"` : ''} ${attrs}>`;

  // activity rows: what and who on the left, amount and site on the right, grouped under a heading for each day
  function actItem(a) {
    const attrs = a.act ? `data-act="${a.act}" data-id="${a.id}"` : `data-go="${a.go}"`; const p = proj(a.pid);
    return `<button class="ac" ${attrs}><span class="li-ic i-${a.icon}">${icon(a.icon, 16)}</span>
      <span class="ac-l"><b>${esc(t(a.title))}</b><span>${esc(a.sub || '')}</span></span>
      <span class="ac-r"><b class="${a.amount > 0 ? 'in' : ''}">${a.amount > 0 ? '+' : a.act ? '' : '−'}${inr(Math.abs(a.amount))}</b><span>${isPending(a.id) ? `<span class="act-pend" role="img" aria-label="${t('Pending sync')}" title="${t('Pending sync')}">${icon('cloudOff', 11)}</span> ` : ''}${p ? esc(p.name) : ''}</span></span></button>`;
  }
  const actDays = (items) => items.reduce((g, a) => { const l = g[g.length - 1]; if (l && l.date === a.date) l.items.push(a); else g.push({ date: a.date, items: [a] }); return g; }, []);
  function actHead(g, totals) {
    const day = g.date === TODAY ? t('Today') : g.date === addDays(TODAY, -1) ? t('Yesterday') : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(D(g.date)).getUTCDay()];
    const inn = sum(g.items.filter((a) => a.amount > 0), (a) => a.amount); const out = -sum(g.items.filter((a) => a.amount < 0 && !a.act), /* a purchase is not a payment */ (a) => a.amount);
    return `<div class="ac-day"><b>${day}</b><span>${g.date.slice(0, 4) === TODAY.slice(0, 4) ? dShort(g.date) : dFmt(g.date)}</span>${totals ? `<em>${inn ? `<i class="in">+${inr(inn)}</i>` : ''}${out ? `<i>−${inr(out)}</i>` : ''}</em>` : ''}</div>`;
  }

  // ---------- charts ----------
  function donut(parts, size = 128, th = 24) {
    const total = sum(parts, (p) => p.v) || 1; const r = (size - th) / 2; const c = 2 * Math.PI * r; let acc = 0;
    const segs = parts.filter((p) => p.v > 0).map((p) => { const len = (p.v / total) * c; const s = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${p.color}" stroke-width="${th}" stroke-dasharray="${len} ${c - len}" stroke-dashoffset="${-acc}" transform="rotate(-90 ${size / 2} ${size / 2})"/>`; acc += len; return s; });
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Breakdown chart"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#EEF2FA" stroke-width="${th}"/>${segs.join('')}</svg>`;
  }
  function barChart(series, { h = 140, colors } = {}) {
    const W = 330, H = h, pb = 22, pt = 18; const n = series.length; const max = Math.max(...series.map((s) => s.v), 1);
    const slot = (W - 10) / n; const bw = Math.min(26, slot * 0.55);
    const pal = colors || [['#9BE85A', '#3FAE1A'], ['#6FA0FF', '#2F6BFF'], ['#FFE08A', '#F6B94A'], ['#7FB2FF', '#3B82F6'], ['#C5F57A', '#7ED321'], ['#FFD36B', '#F59E0B']];
    const gid = 'bg' + Math.random().toString(36).slice(2, 7);
    const defs = `<defs>${pal.map((c, i) => Array.isArray(c) ? `<linearGradient id="${gid}${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient>` : '').join('')}</defs>`;
    const fillOf = (i) => (Array.isArray(pal[i % pal.length]) ? `url(#${gid}${i % pal.length})` : pal[i % pal.length]);
    return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Monthly amounts">${defs}${series.map((s, i) => {
      const bh = ((H - pb - pt) * s.v) / max; const x = 5 + i * slot + (slot - bw) / 2; const y = H - pb - bh;
      return `<rect x="${x}" y="${y}" width="${bw}" height="${Math.max(bh, 1)}" rx="6" fill="${s.color || fillOf(i)}"><title>${s.label}: ${inr(s.v)}</title></rect><text x="${x + bw / 2}" y="${H - 6}" font-size="10" text-anchor="middle" fill="#5B6787">${s.label}</text><text x="${x + bw / 2}" y="${y - 4}" font-size="8.5" text-anchor="middle" fill="#5B6787">${s.v ? inrK(s.v).replace('₹', '') : ''}</text>`;
    }).join('')}</svg>`;
  }

  // ================= sheets, toasts =================
  function openSheet(html, { title = '', cls = '' } = {}) {
    closeSheet();
    const el = document.createElement('div'); el.className = 'sheet-wrap'; el.id = 'sheet';
    el.innerHTML = `<div class="sheet-bg" data-act="close-sheet"></div><div class="sheet ${cls}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="grab"></div>${title ? `<div class="sheet-h"><h2>${title}</h2><button class="icon-btn" data-act="close-sheet" aria-label="Close">${icon('x')}</button></div>` : ''}<div class="sheet-body">${html}</div></div>`;
    app.appendChild(el);
    requestAnimationFrame(() => el.classList.add('in'));
    fillPictures(el);
  }
  function closeSheet() { const s = document.getElementById('sheet'); if (s) s.remove(); }
  let toastT;
  function toast(msg, ok = true) {
    let el = document.getElementById('toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; el.setAttribute('role', 'status'); app.appendChild(el); }
    el.className = 'toast show' + (ok ? '' : ' err'); el.innerHTML = `${icon(ok ? 'check' : 'alert', 18)}<span>${esc(msg)}</span>`;
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2600);
  }

  // ================= views =================
  let splashTimer;
  function vSplash() {
    clearTimeout(splashTimer);
    splashTimer = setTimeout(() => { if (route().name === 'splash') replaceTo(unlocked() ? '#/home' : '#/login'); }, 2000);
    return {
      nav: false, html: `<div class="splash">
      <div class="splash-top">${logo(92)}<div class="brand">Construct<span>Flow</span></div><div class="tag">${t('Build')} • ${t('Track')} • ${t('Grow')}</div></div>
      <div class="splash-art">${splashPhoto()}${skyline()}</div>
      <div class="splash-bottom"><p class="splash-line">${t('Smart Construction Management at')} <span>${t('Your Fingertips')}</span></p>
      <div class="spinner" role="status" aria-label="Loading"></div><p class="muted-w">${t('Getting Started...')}</p></div></div>`,
    };
  }
  // ---------- login, PIN and fingerprint ----------
  const A = window.AUTH; const LOCK_AFTER = 5 * 60 * 1000; // locks after 5 minutes in the background
  let pin = ''; let pinBusy = false; let canBio = false; let resetToken = ''; let firstLogin = null; // firstLogin: the number and temporary PIN, until the owner's own PIN is chosen
  let authStep = ''; let authMsg = ''; let authNew = false; // authNew: just logged in, so the fingerprint is offered next
  const unlocked = () => !!sessionStorage.getItem('cf-unlocked');
  const firstName = () => ((A.account() || {}).name || '').split(' ')[0];
  const phoneField = (val = '') => field(t('Phone number'), `<span class="ph-in"><i>${icon('phone', 16)}+91</i>${inp('phone', 'tel', val ? normPhone(val) || val : '', 'inputmode="tel" autocomplete="tel-national" maxlength="16"')}</span>`);
  // four boxes over one real field, so the keyboard, paste and saved logins work as usual
  const pinField = (name, label, auto = 'off') => `<div class="field"><span class="lbl">${t(label)}</span><span class="pin-in"><input name="${name}" type="password" inputmode="numeric" autocomplete="${auto}" maxlength="4" data-pin aria-label="${t(label)}">${'<i></i>'.repeat(4)}<button type="button" class="pin-eye" data-act="pin-eye" aria-label="${t('Show PIN')}" aria-pressed="false">${icon('eye', 18)}</button></span></div>`;
  function pinBoxes(el) {
    const v = el.value.replace(/\D/g, '').slice(0, 4); if (v !== el.value) el.value = v; const open = el.type === 'text';
    [...el.parentElement.querySelectorAll('i')].forEach((b, k) => { b.className = `${v[k] ? 'on' : ''}${k === Math.min(v.length, 3) ? ' cur' : ''}`; b.textContent = v[k] ? (open ? v[k] : '•') : ''; });
  }
  for (const ev of ['input', 'focusin']) document.addEventListener(ev, (e) => { if (e.target.dataset && e.target.dataset.pin !== undefined) pinBoxes(e.target); }, true);
  const authPage = (title, sub, body, cls = '') => `<div class="login ${cls}"><div class="lg-hero"><img src="img/splash.jpg" alt=""><div class="lg-brand">${logo(58)}<b>Construct<span>Flow</span></b><small>${t('Build')} • ${t('Track')} • ${t('Grow')}</small></div></div>
      <div class="lg-sheet"><h2>${title}</h2><p class="lg-sub">${sub}</p>${body}</div></div>`;
  const authForm = (kind, body, button, foot = '') => `${authMsg ? `<p class="note">${icon('info', 14)} ${esc(t(authMsg))}</p>` : ''}<form class="lg-form form" data-auth="${kind}" novalidate>${body}<button class="btn primary block" type="submit">${t(button)}</button></form>${foot}`;
  const linkBtn = (step, label) => `<button type="button" class="link-btn" data-act="auth-step" data-v="${step}">${t(label)}</button>`;
  const authStepNow = () => (authNew ? 'bio' : authStep || (A.canUsePin() ? 'pin' : 'login'));
  function loginHtml() {
    pin = ''; const a = A.account() || {};
    switch (authStepNow()) {
      case 'pin': return authPage(`${t('Welcome back')}, ${esc(firstName())}`, t('Enter your PIN'), `<div class="pin-dots" aria-hidden="true">${'<i></i>'.repeat(4)}</div><p class="pin-msg" role="alert">${esc(t(authMsg))}</p>
        <div class="keypad">${['1', '2', '3', '4', '5', '6', '7', '8', '9', 'bio', '0', 'del'].map((k) => (k === 'bio' ? (canBio && a.bio ? `<button class="key ghost" data-act="pin-bio" aria-label="${t('Unlock with fingerprint')}">${icon('finger', 28)}</button>` : '<span></span>')
    : k === 'del' ? `<button class="key ghost" data-act="pin-del" aria-label="${t('Delete digit')}">${icon('back', 22)}</button>` : `<button class="key" data-act="pin" data-d="${k}">${k}</button>`)).join('')}</div>${linkBtn('forgot', 'Forgot PIN?')}`, 'lg-pin');
      case 'bio': return authPage(t('Unlock with fingerprint?'), t('Open the app with your fingerprint or face instead of the PIN. The PIN always works too.'), `<span class="lg-badge">${icon('finger', 44)}</span>
        <button class="btn primary block" data-act="bio-yes">${t('Turn on')}</button><button class="link-btn" data-act="bio-no">${t('Not now')}</button>`);
      case 'first': return authPage(t('Choose your own PIN'), t('You logged in with a temporary PIN. Choose your own 4 digits to go on.'), authForm('first', pinField('next', 'New PIN') + pinField('again', 'New PIN again'), 'Save PIN and log in', linkBtn('login', 'Back to login')));
      case 'forgot': return authPage(t('Forgot PIN'), t('We will send you a link to choose a new PIN.'), authForm('forgot', phoneField(a.phone), 'Send link', linkBtn('', 'Back to login')));
      case 'sent': return authPage(t('Link sent'), t('If this number has an account, a link is on its way. It works once, for 30 minutes.'), `<span class="lg-badge">${icon('check', 40)}</span>${linkBtn('', 'Back to login')}`);
      default: return authPage(t('Welcome'), t('Log in with your phone number and PIN'), authForm('login', phoneField(a.phone) + pinField('pin', 'PIN', 'current-password'), 'Log in', linkBtn('forgot', 'Forgot PIN?')));
    }
  }
  const vLogin = () => ({ nav: false, html: loginHtml() });
  function vReset(token) {
    if (token) { resetToken = token; authMsg = ''; history.replaceState(null, '', '#/reset'); } // the key does not stay in the address or the history
    return { nav: false, html: authPage(t('Choose a new PIN'), t('4 digits. You will use it to log in and to open the app.'), authForm('reset', pinField('pin', 'New PIN') + pinField('again', 'New PIN again'), 'Save PIN', `<button type="button" class="link-btn" data-act="to-login">${t('Back to login')}</button>`)) };
  }
  // The lock covers the open screen instead of leaving it, so a half-filled form is still there after unlocking.
  const lockEl = () => document.getElementById('lock');
  function authShow(step, msg = '') {
    if (step !== undefined) authStep = step; authMsg = msg;
    if (lockEl()) lockEl().innerHTML = loginHtml(); else if (route().name === 'login') render(); else replaceTo('#/login');
  }
  function lockNow() {
    sessionStorage.removeItem('cf-unlocked'); authNew = false; authStep = ''; authMsg = '';
    if (lockEl() || ['splash', 'login', 'reset'].includes(route().name)) return;
    closeBell(); if (document.activeElement) document.activeElement.blur();
    [...app.children].forEach((x) => { x.inert = true; });
    const el = document.createElement('div'); el.id = 'lock'; el.innerHTML = loginHtml(); app.appendChild(el);
  }
  function unlock() {
    sessionStorage.setItem('cf-unlocked', '1'); authNew = false; authStep = ''; authMsg = '';
    const el = lockEl(); if (!el) { depth = 0; replaceTo('#/home'); return; }
    el.remove(); [...app.children].forEach((x) => { x.inert = false; });
    if (location.hash !== lastRoute) render();
  }
  function emptyDevice() { // removes every record kept on this device; only the language stays
    const gone = Promise.all([S.wipe(), DOCS.clear()]); freeUrls(); taken.clear(); prefs.offline = false; savePrefs(); clearTimeout(syncTimer);
    drafts.clear(); fstate = {}; ops = []; shots = []; if (lockEl()) lockEl().remove(); closeSheet(); closeViewer(); buildDb(); return gone;
  }
  function toLogin(msg) { sessionStorage.removeItem('cf-unlocked'); authNew = false; authStep = ''; authMsg = msg || ''; depth = 0; if (route().name === 'login') render({ force: true }); else replaceTo('#/login'); }
  async function pinDone() {
    pinBusy = true;
    try {
      const r = await A.checkPin(pin); if (r.ok) return unlock();
      authShow(r.left ? '' : 'login', !r.left ? 'Too many wrong PINs. Log in with your phone number and PIN.' : r.left === 1 ? 'Wrong PIN. 1 try left.' : 'Wrong PIN. Try again.');
    } finally { pinBusy = false; }
  }
  const pinDots = () => document.querySelectorAll('.pin-dots i').forEach((d, i) => d.classList.toggle('on', i < pin.length));
  function pinKey(d) { if (pinBusy || pin.length >= 4) return; const m = document.querySelector('.pin-msg'); if (m) m.textContent = ''; pin += d; pinDots(); if (pin.length === 4) setTimeout(pinDone, 120); }
  function pinDel() { if (!pinBusy) { pin = pin.slice(0, -1); pinDots(); } }
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !app.querySelector('.keypad') || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (/^\d$/.test(e.key)) pinKey(e.key); else if (e.key === 'Backspace') { e.preventDefault(); pinDel(); }
  });
  const { loginPhone, pinProblem } = window.CF_RULES; const PHONE10 = 'Enter a 10-digit mobile number.';
  const newPin = (next, again, phone) => { const bad = pinProblem(next.value, phone); return bad ? { [next.name]: bad } : next.value !== again.value ? { [again.name]: 'The two PINs are not the same.' } : null; };
  async function loggedIn(r) {
    if (r.other) await emptyDevice(); // another person's records never stay on the device
    fails = 0; doSync(); if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); // asks the browser not to clear the records when space is low
    if (canBio) { authNew = true; authShow(''); } else unlock();
  }
  // each returns the messages for the fields, or nothing when it worked
  const AUTH_SUBMIT = {
    async login(f) {
      const e = {}; if (!loginPhone(f.phone.value)) e.phone = PHONE10; if (!/^\d{4}$/.test(f.pin.value)) e.pin = 'Enter 4 digits.'; if (Object.keys(e).length) return e;
      const r = await A.login(f.phone.value, f.pin.value); if (!r.ok) { if (r.field === 'pin' && r.status === 401) { f.pin.value = ''; pinBoxes(f.pin); } return { [r.field || 'pin']: r.error }; }
      if (r.temporary) { firstLogin = { phone: f.phone.value, pin: f.pin.value }; authShow('first'); return; }
      await loggedIn(r);
    },
    async first(f) {
      if (f.next.value === firstLogin.pin) return { next: 'Choose another PIN than the temporary one.' };
      const e = newPin(f.next, f.again, loginPhone(firstLogin.phone)); if (e) return e;
      const r = await A.login(firstLogin.phone, firstLogin.pin, f.next.value);
      if (!r.ok) { if (r.status !== 401) return { [r.field === 'next' || r.offline ? 'next' : 'again']: r.error }; authShow('login', r.error); return; } // the temporary PIN was replaced meanwhile
      firstLogin = null; await loggedIn(r);
    },
    async forgot(f) {
      if (!loginPhone(f.phone.value)) return { phone: PHONE10 };
      const r = await A.api('auth/forgot', { phone: f.phone.value }); if (!r.ok) return { phone: r.error }; authShow('sent');
    },
    async reset(f) {
      const e = newPin(f.pin, f.again); if (e) return e;
      const r = await A.api('auth/reset', { token: resetToken, pin: f.pin.value }); if (!r.ok) return { pin: r.error };
      resetToken = ''; if (A.account()) A.end(); toLogin(); setTimeout(() => toast(t('PIN saved. Log in with it.')), 150); // after the login screen is drawn
    },
    async pin(f) {
      if (!/^\d{4}$/.test(f.current.value)) return { current: 'Enter 4 digits.' };
      const e = newPin(f.next, f.again, (A.account() || {}).phone); if (e) return e;
      const r = await A.api('auth/pin', { current: f.current.value, next: f.next.value }); if (!r.ok) return { [r.field || 'current']: r.error };
      await A.setPin(f.next.value); closeSheet(); toast(t('PIN changed. Other devices are logged out.'));
    },
  };
  document.addEventListener('submit', async (e) => {
    const f = e.target; if (!f.dataset.auth) return; e.preventDefault(); const btn = f.querySelector('[type="submit"]'); if (btn.disabled) return;
    clearErrs(f); btn.disabled = true;
    try { const errs = await AUTH_SUBMIT[f.dataset.auth](f); if (errs && f.isConnected) showErrs(f, errs); } finally { btn.disabled = false; }
  });
  A.onEnd(async (erase) => { // the server says this device is logged out
    if (erase) { A.forget(); await emptyDevice(); toLogin('This device was logged out. Its records were removed.'); return; }
    if ((A.account() || {}).ended) return; A.end();
    if (['login', 'reset'].includes(route().name) || lockEl()) { if (!authNew && route().name !== 'reset') authShow('login', 'Please log in again.'); return; }
    if (route().name !== 'splash') { lockNow(); authShow('', 'Please log in again.'); }
  });
  function vDevices() {
    const box = (html) => ({ nav: 'more', html: `${topbar(t('Logged-in devices'))}<div class="body" id="devices">${html}</div>` });
    A.api('auth/devices').then((r) => {
      const el = document.getElementById('devices'); if (!el) return;
      if (!r.ok) { el.innerHTML = empty(t(r.error)); return; }
      const when = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
      el.innerHTML = `<div class="card list">${r.devices.map((d) => `<div class="li"><span class="li-ic tone-${d.current ? 'green' : 'blue'}">${icon('phone', 20)}</span><span class="li-main"><b>${esc(d.name)}</b><span>${d.current ? t('This device') : `${t('Logged in')} ${esc(when(d.since))}`}</span></span>${d.current ? '' : `<button class="mini-btn" data-act="device-out" data-id="${esc(d.id)}" data-name="${esc(d.name)}">${t('Log out')}</button>`}</div>`).join('')}</div>
        <p class="muted small">${t('Lost a phone? Log it out here. Its records are removed the next time it is online.')} ${t('Then change your PIN in Settings.')}</p>`;
    });
    return box(`<p class="muted small">${t('Loading…')}</p>`);
  }

  // one action: a small coloured icon and a short label (Home, the site page and the + menu)
  const qaBtn = (attrs, ic, label) => `<button ${attrs}><span class="qa-ic i-${ic}">${icon(ic, 18)}</span><span>${t(label)}</span></button>`;
  const quickRow = () => `<div class="qa qa-home" role="toolbar" aria-label="${t('Quick Actions')}">
      ${qaBtn('data-go="#/new/site"', 'sites', 'Add Site')}${qaBtn('data-go="#/new/receipt"', 'rupee', 'Receive Funds')}${qaBtn('data-go="#/new/expense"', 'receipt', 'Add Expense')}
      ${qaBtn('data-go="#/new/material"', 'cart', 'Add Material')}${qaBtn('data-act="workers-pick"', 'hardhat', 'Add Workers')}${qaBtn('data-act="wages-pick"', 'users', 'Wages')}</div>`;
  const siteQuickRow = (pid) => `<div class="qa qa-site" role="toolbar" aria-label="${t('Quick Actions')}">
      ${qaBtn(`data-go="#/new/expense?site=${pid}"`, 'receipt', 'Add Expense')}${qaBtn(`data-go="#/new/receipt?site=${pid}"`, 'rupee', 'Add Income')}${qaBtn(`data-go="#/new/material?site=${pid}"`, 'cart', 'Add Material')}
      ${qaBtn(`data-go="#/wages?site=${pid}"`, 'users', 'Wages')}${qaBtn(`data-go="#/new/expense?site=${pid}&cat=transport"`, 'truck', 'Equipment')}</div>`;
  const wface = (w, size = 44) => (picture(w.photo) ? `<img class="w-photo" src="${picture(w.photo)}" width="${size}" height="${size}" alt="" style="width:${size}px;height:${size}px">` : face(w.name, size));
  const HOME_SITES = 10; // two columns; with more sites the last one becomes "+N more"
  const HOME_ACTIVITY = 8;
  const firstSite = () => `<div class="card">${empty(t('No sites yet. Add your first site to begin.'), 'sites')}<button class="btn primary block" data-go="#/new/site">${icon('plus', 18)} ${t('Add Site')}</button></div>`;
  // shown when a page needs a site, supplier or worker and there is none yet
  const vNeed = (title, msg, go, label, ic) => ({ nav: 'home', html: `${topbar(title)}<div class="body"><div class="card">${empty(t(msg), ic)}<button class="btn primary block" data-go="${go}">${icon('plus', 18)} ${t(label)}</button></div></div>` });
  const vLoading = () => ({ nav: false, html: `<div class="first-load">${logo(64)}${isOnline() && !fails ? '<div class="spinner" role="status"></div>' : ''}<b>${t(isOnline() ? 'Getting your records…' : 'No internet connection. Connect and try again.')}</b><p>${t('This is needed only the first time on this device.')}</p>${isOnline() && !fails ? '' : `<button class="btn primary" data-act="sync-now">${t('Try again')}</button>`}</div>` });
  function vHome() {
    const notes = notifications().length;
    const list = ['active', 'stopped', 'completed'].flatMap((st) => db.projects.filter((p) => p.status === st));
    const more = list.length > HOME_SITES;
    const row = (p) => `<button class="hs" data-go="#/site/${p.id}" aria-label="${esc(p.name)}, ${t(siteState(p)[0])}"><span class="hs-top">${siteIcon(p, 15)}${sitePill(p)}</span>
          <span class="hs-name"><b>${esc(p.name)}</b><small>${icon('pin', 11)}<i>${esc(p.location)}</i></small></span></button>`;
    return {
      nav: 'home', html: `<header class="hdr"><div class="tb">${SHOW_MENU ? `<button class="icon-btn w" data-go="#/more" aria-label="Menu">${icon('menu')}</button>` : ''}<span class="hdr-logo">${logo(34)}</span>
        <div class="tb-title"><h1>ConstructFlow</h1><p>${t('Hello')}, ${esc(firstName())}</p></div>
        <div class="tb-actions"><span data-syncslot>${syncChip()}</span><button class="icon-btn w bell" data-act="bell" aria-haspopup="dialog" aria-expanded="${!!document.getElementById('np')}" aria-label="${t('Notifications')}, ${notes}">${icon('bell')}${notes ? `<span class="badge">${notes}</span>` : ''}</button></div></div></header>
      <div class="body">
        ${sectionHead(t('Sites'), `<button class="link" data-go="#/sites">${t('View All')} ${icon('chevron', 12)}</button>`)}
        <div class="hs-grid" role="group" aria-label="${t('Sites')}">${list.slice(0, more ? HOME_SITES - 1 : HOME_SITES).map(row).join('')}${more ? `<button class="hs hs-more" data-go="#/sites"><span class="hs-ic">${icon('more', 15)}</span><b>+${list.length - HOME_SITES + 1} more</b></button>` : ''}</div>${list.length ? '' : firstSite()}
        ${sectionHead(t('Quick Actions'))}
        ${quickRow()}
        ${sectionHead(t('Recent Activity'), `<button class="link" data-go="#/activity">${t('View All')} ${icon('chevron', 12)}</button>`)}
        <div class="card list act-card">${actDays(activity(null, HOME_ACTIVITY)).map((g) => actHead(g) + g.items.map(actItem).join('')).join('') || empty(t('Your entries will be listed here.'), 'clock')}</div>
      </div>`,
    };
  }

  const sitePill = (p) => { const [label, cls] = siteState(p); return `<span class="pill ${cls}">${t(label)}</span>`; };
  const progBar = (p) => `<span class="pbar ${siteState(p)[1]}"><i style="width:${siteProgress(p)}%"></i></span>`;
  const progRow = (p) => `<span class="prog-row"><small>${t('Completion')}</small>${progBar(p)}<b>${siteProgress(p)}%</b></span>`;
  function siteCard(p) {
    const s = projectStats(p.id); const done = p.status === 'completed';
    return `<button class="site-card" data-go="#/site/${p.id}"><span class="sc-top">${siteIcon(p, 18)}<span class="li-main"><b>${esc(p.name)}</b><span>${icon('pin', 11)} ${esc(p.location)}${p.area ? ` · ${num(p.area)} sq ft` : ''}</span></span>${sitePill(p)}</span>
      <span class="sc-bars"><span><small>${t('Completion')}</small><b>${siteProgress(p)}%</b>${progBar(p)}</span><span><small>${t('Budget used')}</small><b class="${s.over ? 'neg' : ''}">${s.used}%</b>${bar(Math.min(100, s.used), s.over ? '#E5484D' : undefined, true)}</span></span>
      <span class="sc-nums"><span><small>${t('Budget')}</small><b>${inrK(p.budget)}</b></span><span><small>${t('Spent')}</small><b>${inrK(s.cost)}</b></span><span><small>${done ? t('Profit') : t('Available')}</small><b class="${done ? (pnl(p.id).profit >= 0 ? 'pos' : 'neg') : ''}">${inrK(done ? pnl(p.id).profit : s.available)}</b></span></span>
      ${!done && s.over ? `<span class="warn">${icon('alert', 12)} Over budget by ${inr(-s.remaining)}</span>` : ''}${pendingTag(p.id)}</button>`;
  }
  function vSites() {
    const list = db.projects.filter((p) => ui.sitesTab === 'all' || p.status === ui.sitesTab);
    return {
      nav: 'sites', html: `${topbar(t('Sites'), { backBtn: false, actions: `<button class="icon-btn w" data-go="#/new/site" aria-label="${t('Add Site')}">${icon('plus')}</button>` })}
      <div class="body">${chips('sites-tab', [['active', t('On Going')], ['stopped', t('Stopped')], ['completed', t('Completed')], ['all', t('All')]], ui.sitesTab)}
      ${list.length ? list.map(siteCard).join('') : empty('No sites here yet.', 'sites')}</div>`,
    };
  }

  // ---------- project detail ----------
  const SITE_TABS = [['overview', 'Overview'], ['gallery', 'Gallery'], ['docs', 'Documents'], ['expenses', 'Expenses'], ['materials', 'Materials'], ['funds', 'Funds'], ['labour', 'Workers'], ['budget', 'Budget'], ['pnl', 'Profit & Loss']];
  function vSite(id, tab = 'overview') {
    const p = proj(id); if (!p) return vNotFound();
    const s = projectStats(id);
    const body = { overview: siteOverview, gallery: siteGallery, docs: siteDocs, materials: siteMaterials, expenses: siteExpenses, funds: siteFunds, labour: siteLabour, budget: siteBudget, pnl: sitePnl }[tab] || siteOverview;
    return {
      nav: 'sites', html: `${topbar(body === siteOverview ? t('Site Details') : esc(p.name), { sub: body === siteOverview ? '' : `${esc(p.location)}${p.area ? ` · ${num(p.area)} sq ft` : ''}`, actions: `<button class="icon-btn w" data-act="site-menu" data-id="${id}" aria-label="Site options">${icon('more', 20)}</button>` })}
      <div class="body">
        <div class="card qa-card">${siteQuickRow(id)}</div>
        <div class="tabs" role="tablist">${SITE_TABS.map(([k, l]) => `<button role="tab" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}" data-act="site-tab" data-v="#/site/${id}/${k}">${t(l)}${k === 'docs' && siteFiles(id).length ? ` <span class="tab-n">${siteFiles(id).length}</span>` : ''}</button>`).join('')}</div>
        ${body(p, s)}
      </div>`,
    };
  }
  function siteOverview(p, s) {
    const cl = person(p.client); const done = p.status === 'completed';
    const cell = (ic, label, v) => `<div>${icon(ic, 15)}<span><small>${t(label)}</small><b>${v}</b></span></div>`;
    const pays = byP('payments', p.id);
    return `${!done && s.received === 0 && s.cost === 0 && !pays.length && p.start < TODAY ? `<button class="card open-ask" data-go="#/opening/${p.id}"><span class="li-ic tone-orange">${icon('clock', 16)}</span><span class="li-main"><b>${t('Was this site already running?')}</b><span>${t('Enter the opening figures once')}</span></span>${icon('chevron', 16)}</button>` : ''}<div class="card so-card st-${siteState(p)[1]}"><div class="so-h">${siteIcon(p, 18)}<span class="so-t"><b>${esc(p.name)}</b><small>${icon('pin', 11)} ${esc(p.location)}${p.area ? ` · ${num(p.area)} sq ft` : ''}</small></span>${sitePill(p)}</div><div class="so-top">${progRow(p)}</div>
        <div class="so-grid">${cell('calendar', 'Start Date', dFmt(p.start))}${cell('calendar', done ? 'Completed on' : 'Expected Completion', dFmt(done ? p.actualEnd : p.expectedEnd))}${cell('target', 'Budget', inr(p.budget))}${cell('rupee', 'Amount Spent', inr(s.cost))}</div></div>
      <div class="card list exp-card">${sectionHead(t('Expenses'), `<button class="link" data-go="#/new/expense?site=${p.id}">${icon('plus', 13)} ${t('Add Expense')}</button>`)}
        ${pays.slice(-5).reverse().map(expItem).join('') || empty('No expenses yet.', 'receipt')}
        ${pays.length ? `<button class="more-row" data-act="site-tab" data-v="#/site/${p.id}/expenses">${t('Full expense history')} (${pays.length}) ${icon('chevron', 13)}</button>` : ''}</div>
      <div class="card">${kv([
        ['Funds received', inr(s.received)], ['Funds available', inr(s.available), 'hl'],
        ['Supplier dues', inr(s.supDue)], ['Wages due', inr(s.wageDue)],
        [t('Budget used'), `${s.used}% <span class="tag ${s.over ? 'bad' : 'good'}">${s.over ? t('Over budget') : t('Within budget')}</span>`],
        ['Client', `<a href="#/person/${p.client}">${esc(cl.name)}</a>`],
        cl.phone && [t('Client phone'), `<a href="tel:${esc(cl.phone.replace(/[^\d+]/g, ''))}">${esc(cl.phone)}</a>`],
        (cl.address || cl.place) && [t('Client address'), `<span class="pre">${esc(cl.address || cl.place)}</span>`],
      ])}</div>
      ${p.desc ? `<div class="card">${sectionHead(t('About this project'))}<p class="pre">${esc(p.desc)}</p></div>` : ''}
      <button class="btn ghost block" data-act="open-report" data-tab="site" data-site="${p.id}">${t('View Full Details')} ${icon('chevron', 18)}</button>`;
  }
  const siteMaterials = (p) => matPanel(p.id);
  // one payment: category, date, who was paid and the amount
  function expItem(pay) {
    const who = pay.kind === 'wages' ? nWorkers(dayCrew(pay).length) : pay.kind === 'supplier' ? supplier(pay.sid).name : pay.wid ? worker(pay.wid).name : pay.paidTo || '';
    const ic = pay.cat === 'labour' ? 'users' : pay.kind === 'supplier' ? 'cart' : pay.cat === 'transport' ? 'truck' : 'receipt';
    const what = pay.kind === 'supplier' ? '' : pay.kind === 'salary' || pay.kind === 'wages' ? 'Wages' : pay.kind === 'advance' ? 'Advance' : pay.desc || '';
    return `<button class="li act" data-go="#/payment/${pay.id}"><span class="li-ic i-${ic}">${icon(ic, 15)}</span>
      <span class="li-main"><b>${esc(catName(pay.cat))}</b><span>${[who && `${t('Paid to')} ${esc(who)}`, esc(what)].filter(Boolean).join(' · ')}</span></span>
      <span class="li-amt">${inr(pay.amount)}<small>${isPending(pay.id) ? `<span class="act-pend" role="img" aria-label="${t('Pending sync')}" title="${t('Pending sync')}">${icon('cloudOff', 11)}</span> ` : ''}${dFmt(pay.date)}</small></span></button>`;
  }
  const shortName = (n) => { const w = n.split(' '); return w[0] === 'Dr.' ? `${w[0]} ${w[1]}` : w[0]; };
  const fundNames = (pay) => (pay.common ? t('Project fund') : (pay.funding || []).map((f) => esc(shortName(person(f.person).name))).join(', '));
  function siteExpenses(p) {
    const f = ui.expFilter;
    const pays = byP('payments', p.id).filter((x) => f === 'all' || x.cat === f).slice().reverse();
    return `<div class="card exp-head"><span><small>${f === 'all' ? t('Total paid out') : catName(f)}</small><b>${inr(sum(pays, (x) => x.amount))}</b><small>${pays.length} ${pays.length === 1 ? t('entry') : t('entries')}</small></span>
        <button class="btn green" data-go="#/new/expense?site=${p.id}">${icon('plus', 16)} ${t('Add Expense')}</button></div>
      ${chips('exp-filter', [['all', t('All')]].concat(LIST.categories.map((ct) => [ct.id, ct.id === 'transport' ? t('Equip. & Transport') : catName(ct.id)])), f)}
      <div class="card list">${pays.slice(0, ui.expLimit).map(expItem).join('') || empty('No expenses here yet.', 'receipt')}</div>
      ${pays.length > ui.expLimit ? `<button class="btn ghost block" data-act="exp-more">Show more (${pays.length - ui.expLimit})</button>` : ''}`;
  }
  function personRow(pr, pid) {
    const f = personFunds(pr.id, pid);
    return `<button class="li" data-go="#/person/${pr.id}">${face(pr.name, 32)}<span class="li-main"><b>${esc(pr.name)}</b><span>${esc(pr.role)} · ${t('Received')} ${inr(f.received)}</span>${bar(pct(f.used, f.received), '', true)}</span>
      <span class="li-amt"><small>${t('Balance')}</small>${inr(f.balance)}</span></button>`;
  }
  function siteFunds(p, s) {
    const rc = byP('receipts', p.id);
    const inc = rc.filter((x) => x.type === 'revenue'); const loans = rc.filter((x) => x.type !== 'revenue');
    const tab = ui.fundsTabPid === p.id && ui.fundsTab === 'loans' ? 'loans' : 'income';
    const clients = [...new Set(inc.map((x) => x.person))].map((id) => ({ pr: person(id), total: sum(inc.filter((x) => x.person === id), (x) => x.amount) })).sort((a, b) => b.total - a.total);
    const incomeHtml = `<div class="card list">${clients.map(({ pr, total }) => `<button class="li" data-go="#/person/${pr.id}">${face(pr.name, 32)}<span class="li-main"><b>${esc(pr.name)}</b></span><span class="li-amt pos">${inr(total)}</span>${icon('chevron', 14, 'muted')}</button>`).join('') || empty('No client income yet.', 'rupee')}</div>`;
    const loansHtml = loans.length ? `<div class="loan-list">${loans.slice().reverse().map((r) => loanCard(r, p)).join('')}</div>` : `<div class="card">${empty('No loans or own money recorded.', 'rupee')}</div>`;
    return `<div class="card total-amt"><small>${t('Total Amount')}</small><b>${inr(s.received)}</b>
        <div class="ta-split"><span><i style="background:#2F6BFF"></i>${t('Client Income')}<b>${inr(s.revenue)}</b></span><span><i style="background:#4CC21F"></i>${t('Loans')}<b>${inr(s.investment)}</b></span></div>
        ${bar(pct(s.revenue, s.received), '#2F6BFF')}
        <div class="ta-row"><span>Spent from project fund<b>${inr(s.paid)}</b></span><span>${t('Available')}<b class="${s.available >= 0 ? 'pos' : 'neg'}">${inr(s.available)}</b></span></div></div>
      <div class="seg funds-seg" role="tablist">
        <button role="tab" aria-selected="${tab === 'income'}" class="${tab === 'income' ? 'on' : ''}" data-act="funds-tab" data-pid="${p.id}" data-v="income"><span>${t('Client Income')}</span><small>${inrK(s.revenue)}</small></button>
        <button role="tab" aria-selected="${tab === 'loans'}" class="${tab === 'loans' ? 'on' : ''}" data-act="funds-tab" data-pid="${p.id}" data-v="loans"><span>${t('Loans')}</span><small>${inrK(s.investment)}</small></button></div>
      ${tab === 'income' ? incomeHtml : loansHtml}
      <button class="btn green block" data-go="#/new/receipt?site=${p.id}${tab === 'loans' ? '&type=investment' : ''}">${icon('plus', 20)} ${tab === 'loans' ? t('Add Loan') : t('Receive Funds')}</button>
      <button class="btn ghost block" data-act="funds-site" data-v="${p.id}">${t('Fund Utilization')} ${icon('chevron', 16)}</button>`;
  }
  // one loan: who lent it, the notes, date and mode (no client details)
  function loanCard(r, p) {
    const pr = person(r.person);
    return `<div class="card loan-card" data-act="${r.opening ? '' : 'rc-detail'}" data-id="${r.id}"${r.opening ? '' : ' role="button" tabindex="0"'}><div class="lc-top">${face(pr.name, 32)}<span class="li-main"><b>${esc(pr.name)}</b><span>${esc(pr.role)}${pr.phone ? ` · ${esc(pr.phone)}` : ''}</span></span><span class="li-amt pos">${inr(r.amount)}</span></div>
      ${kv([[t('Notes'), `<span class="pre">${esc(r.note || '—')}</span>`], [t('Date'), dFmt(r.date)], [t('Payment mode'), `${esc(t(r.mode))}${r.ref && r.ref !== r.note ? ` · ${esc(r.ref)}` : ''}`]])}${pendingTag(r.id)}</div>`;
  }
  function siteLabour(p) {
    const done = p.status === 'completed'; const crew = crewOn(p.id, done ? p.actualEnd : TODAY); const w = wageTotals(p.id);
    const days = wageDays(p.id); const LIMIT = 7; const shown = ui.wgAll === p.id ? days : days.slice(0, LIMIT);
    return `${sectionHead(`${t('Workers on this site')} <span class="muted small">${crew.length}</span>`, p.status === 'active' ? `<button class="link" data-act="add-workers" data-site="${p.id}">${icon('plus', 13)} ${t('Add Workers')}</button>` : '')}
      <div class="card list">${crew.map((wk) => { const l = workerLedger(wk.id, p.id);
        return `<button class="li act" data-go="#/worker/${wk.id}">${wface(wk, 30)}<span class="li-main"><b>${esc(wk.name)}</b><span>${esc(wk.trade)}${wk.phone ? ' · ' + esc(wk.phone) : ''}</span></span>
          <span class="li-amt day-n">${num(l.days, 1)}<small>${t('days worked')}</small></span></button>`; }).join('') || empty('No workers on this site yet. Tap Add Workers.', 'users')}</div>
      ${sectionHead(t('Daily Wages'), done ? '' : `<button class="link" data-go="#/wages?site=${p.id}">${icon('plus', 13)} ${t('Enter Wages')}</button>`)}
      <div class="card list">${shown.map((d) => `<button class="li act" data-go="#/wages?site=${p.id}&date=${d.date}"><span class="li-ic i-users">${icon('users', 15)}</span><span class="li-main"><b>${dFmt(d.date)}</b><span>${nWorkers(d.n)}${d.shot ? ` · ${icon('image', 12)} ${t('Screenshot')}` : ''}</span></span><span class="li-amt">${inr(d.amount)}${d.ids.some(isPending) ? `<small class="act-pend" title="${t('Pending sync')}">${icon('cloudOff', 11)}</small>` : ''}</span></button>`).join('') || empty('No wages entered yet.', 'rupee')}
        ${days.length > shown.length ? `<button class="more-row" data-act="wg-all" data-pid="${p.id}">${t('Show all')} (${days.length})</button>` : ''}</div>
      <div class="card">${kv([[t('Total wages'), inr(costs(p.id).labour), 'tot'], w.due > 0 && [t('Wages due'), inr(w.due)], w.advBal > 0 && [t('Advance balance'), inr(w.advBal)]].filter(Boolean))}</div>`;
  }
  const statusPill = (a) => (!a ? `<span class="spill nm"><i></i>${t('Not marked')}</span>` : a.status === 'present' ? `<span class="spill ok"><i></i>${t('Present')}</span>` : a.status === 'half' ? `<span class="spill half"><i></i>${t('Half day')}</span>` : `<span class="spill ab"><i></i>${t('Absent')}</span>`);
  function siteBudget(p, s) {
    const b = db.projectBudgets[p.id] || {};
    return `<div class="card">${sectionHead(t('Budget vs Actual'))}${LIST.categories.map((ct) => {
      const est = b[ct.id] || 0; const act = s.costs[ct.id]; const u = pct(act, est); const over = act > est;
      return `<div class="bva"><div class="row between"><b>${catName(ct.id)}</b><span class="${over ? 'neg' : 'muted'} small">${u}% used</span></div>${bar(u, over ? '#E5484D' : ct.color)}
        <div class="row between small muted"><span>Actual ${inr(act)}</span><span>Budget ${inr(est)}</span></div>${over ? `<span class="warn">${icon('alert', 14)} Over by ${inr(act - est)}</span>` : ''}</div>`;
    }).join('')}<div class="two"><button class="add-cat" data-act="cat-add">${icon('plus', 18)} ${t('Add budget category')}</button><button class="add-cat" data-go="#/edit/site/${p.id}">${icon('edit', 16)} ${t('Edit budget')}</button></div></div>
      <div class="card">${kv([
        ['Estimated budget', inr(p.budget)], [t('Cost to date'), inr(s.cost)], ['Budget used', `${pct(s.cost, p.budget)}%`],
        s.over ? ['Over budget by', `<span class="neg">${inr(-s.remaining)}</span>`, 'hl'] : ['Remaining budget', `<span class="pos">${inr(s.remaining)}</span>`, 'hl'],
      ])}</div>
      <button class="btn ghost block" data-go="#/edit/site/${p.id}">${icon('edit', 18)} ${t('Edit budget')}</button>`;
  }
  function pnlStatement(pid) {
    const r = pnl(pid); const p = r.p; const done = p.status === 'completed';
    return `${kv([
      ['Income received', inr(r.revenue), 'hl'],
      ['Loans from partners', `${inr(r.investment)} <span class="muted small">(to be repaid, not income)</span>`],
    ])}<h3 class="h3">Final project cost</h3>${kv([
      ['Cash paid out', inr(r.cashPaid)], ['+ Pending supplier payments', inr(r.supDue)], ['+ Wages due to workers', inr(r.wageDue)],
      ['− Advances to recover from workers', inr(r.advBal)], [t('Final project cost'), inr(r.finalCost), 'tot'],
    ])}<h3 class="h3">Cost by category</h3>${kv(LIST.categories.map((ct) => [catName(ct.id), inr(r.costs[ct.id])]))}
      <div class="pl-result ${r.profit >= 0 ? 'pos' : 'neg'}"><span>${done ? (r.profit >= 0 ? t('Profit') : t('Loss')) : 'Profit so far (received − cost)'}</span><b>${inr(r.profit)}</b><small>${r.revenue ? ((r.profit / r.revenue) * 100).toFixed(1) + '% of revenue' : ''}</small></div>
      ${done ? '' : `<p class="muted small">Draft: the site is still running, so these are the figures to date. The final statement is ready once the site is marked Completed.</p>`}`;
  }
  function sitePnl(p) {
    return `<div class="card">${sectionHead(p.status === 'completed' ? t('Final Project Profit & Loss') : 'Profit & Loss (draft)')}${pnlStatement(p.id)}</div>
      <button class="btn primary block" data-act="export" data-r="pnl" data-site="${p.id}">${icon('download', 18)} ${t('Download Report')}</button>`;
  }

  // ---------- materials ----------
  const MAT_GROUPS = ['Cement', 'Sand', 'Metal', 'Steel', 'Bricks', 'Tiles', 'Wood', 'Other'];
  function mrItem(r, showSite) {
    const it = r.items[0]; const m = mat(it.mat);
    return `<button class="li act" data-act="mr-detail" data-id="${r.id}"><span class="li-main"><b>${esc(m.short)}${it.qty ? ` <i>${qtyFmt(it.qty, it.unit)}</i>` : ''}</b><span>${dShort(r.date)}${showSite ? ' · ' + esc(proj(r.pid)?.name || '') : ''}${r.sid === NO_SUP.id ? '' : ' · ' + esc(supplier(r.sid).name)}</span></span>
      <span class="li-amt">${inr(r.amount)}${isPending(r.id) ? `<small class="act-pend" title="${t('Pending sync')}">${icon('cloudOff', 11)}</small>` : ''}${payPill(r)}</span></button>`;
  }
  // the materials list: totals, Top Materials and receipts on one page. Used for all sites and inside one site.
  function matPanel(pid) {
    const all = byP('materialReceipts', pid || null); const by = {};
    for (const r of all) { if (r.opening) continue; const it = r.items[0]; const x = (by[it.mat] ||= { id: it.mat, qty: 0, unit: it.unit, amount: 0, qAmt: 0, n: 0, last: '', due: 0, sups: new Set() }); x.amount += r.amount; x.n++; x.due += receiptDue(r); if (it.qty) { x.qty += it.qty; x.qAmt += r.amount; } if (r.date > x.last) x.last = r.date; if (r.sid !== NO_SUP.id) x.sups.add(supplier(r.sid).name); }
    const top = Object.values(by).sort((a, b) => b.amount - a.amount).slice(0, 5);
    const pick = by[ui.matPick] ? ui.matPick : ''; const q = ui.matQuery.trim().toLowerCase();
    const list = all.filter((r) => { const m = mat(r.items[0].mat); return (pick ? m.id === pick : ui.matGroup === 'All' || m.group === ui.matGroup) && (!q || [m.name, supplier(r.sid).name, r.invoice, proj(r.pid)?.name].join(' ').toLowerCase().includes(q)); }).slice().reverse();
    const total = sum(all, (r) => r.amount); const due = sum(all, receiptDue);
    const used = new Set(all.map((r) => mat(r.items[0].mat).group));
    const topRow = (x) => { const on = pick === x.id; const u = x.unit === 'Bags' ? 'bag' : x.unit === 'Nos' ? 'no' : x.unit;
      return `<button class="tm-row${on ? ' on' : ''}" data-act="mat-top" data-v="${x.id}" aria-expanded="${on}"><b>${esc(mat(x.id).short)}</b><span>${x.qty ? qtyFmt(x.qty, x.unit) : ''}</span><strong>${inr(x.amount)}</strong>${icon('chevron', 13)}</button>
        ${on ? `<div class="tm-info"><span><small>${t('Average rate')}</small><b>${x.qty ? `${inr(Math.round((x.qAmt / x.qty) * 100) / 100)}/${u}` : '—'}</b></span><span><small>${t('Purchases')}</small><b>${x.n}</b></span><span><small>${t('Last bought')}</small><b>${dFmt(x.last)}</b></span><span><small>${t('Unpaid')}</small><b class="${x.due > 0 ? 'neg' : ''}">${inr(x.due)}</b></span><span class="wide"><small>${t('Supplier')}</small><b>${esc([...x.sups].join(', ') || '—')}</b></span></div>` : ''}`; };
    return `<div class="mat-sum"><span><small>${t('Purchases')}</small><b>${inr(total)}</b></span><span><small>${t('Paid')}</small><b>${inr(total - due)}</b></span><span><small>${t('Unpaid')}</small><b class="${due > 0 ? 'neg' : ''}">${inr(due)}</b></span></div>
      ${top.length ? `<div class="card tm-card">${sectionHead(t('Top Materials'))}${top.map(topRow).join('')}</div>` : ''}
      ${sectionHead(`${pick ? esc(mat(pick).short) : t('Material receipts')} <span class="muted small">${list.length}</span>`, `${pick ? `<button class="link" data-act="mat-top" data-v="${pick}">${t('Show all')}</button>` : ''}<button class="icon-btn" data-act="mat-search" aria-label="${t('Search')}">${icon('search', 16)}</button>`)}
      ${ui.matSearch || q ? `<label class="search">${icon('search', 16)}<input type="search" data-bind="matQuery" value="${esc(ui.matQuery)}" placeholder="Material, supplier, invoice…" aria-label="Search materials"></label>` : ''}
      ${pick || used.size < 2 ? '' : chips('mat-group', [['All', t('All')]].concat(MAT_GROUPS.filter((g) => used.has(g)).map((g) => [g, t(g)])), ui.matGroup)}
      <div class="card list">${list.slice(0, ui.matLimit).map((r) => mrItem(r, !pid)).join('') || empty(all.length ? 'No material receipts match.' : 'No materials yet.')}</div>
      ${list.length > ui.matLimit ? `<button class="btn ghost block" data-act="mat-more">Show more (${list.length - ui.matLimit})</button>` : ''}`;
  }
  function vMaterials() {
    return {
      nav: 'more', html: `${topbar(t('Materials'))}
      <div class="body"><div class="row between filter-row">${sel('matSite', siteOptions(true), ui.matSite, 'data-bind="matSite" aria-label="Filter by site" class="mini"')}<button class="btn green" data-go="#/new/material${ui.matSite ? '?site=' + ui.matSite : ''}">${icon('plus', 16)} ${t('Add Material')}</button></div>
      ${matPanel(ui.matSite)}</div>`,
    };
  }
  function mrDetail(id) {
    const r = db.materialReceipts.find((x) => x.id === id); if (!r) return; if (r.opening) return go(`#/opening/${r.pid}`);
    const it = r.items[0]; const m = mat(it.mat); const due = receiptDue(r); const none = r.sid === NO_SUP.id;
    openSheet(`<div class="row between"><b class="big">${esc(m.name)}</b>${payPill(r)}</div>
      ${kv([[t('Category'), t(m.group)], it.qty && [t('Quantity'), qtyFmt(it.qty, it.unit)], it.rate && [t('Rate'), inr(it.rate)], [t('Site'), `<a href="#/site/${r.pid}/materials">${esc(proj(r.pid).name)}</a>`], [t('Supplier'), none ? '—' : `<a href="#/supplier/${r.sid}">${esc(supplier(r.sid).name)}</a>`], [t('Date'), dFmt(r.date)], [t('Invoice no.'), esc(r.invoice || '—')], r.vehicle && ['Vehicle', esc(r.vehicle)], due > 0 && [t('Unpaid'), `<span class="neg">${inr(due)}</span>`], [t('Total amount'), inr(r.amount), 'tot']])}
      ${r.attachment ? `<button class="att-btn" data-act="bill-open" data-id="${r.id}" aria-label="Open the bill photo">${fileImg(r.attachment, 'att', 'Attached bill')}</button>` : `<p class="muted small">${icon('image', 14)} No bill photo attached.</p>`}
      ${due > 0 ? `<button class="btn green block" data-go="#/new/supplier-payment?supplier=${r.sid}&site=${r.pid}">${icon('rupee', 16)} ${t('Pay Supplier')}</button>` : ''}${entryBtns('material', r.id)}${pendingTag(r.id)}`, { title: 'Material receipt' });
  }
  // money received, in a pop-up
  function rcDetail(id) {
    const r = db.receipts.find((x) => x.id === id); if (!r) return; if (r.opening) return go(`#/opening/${r.pid}`); const pr = person(r.person); const pay = r.payId && db.payments.find((x) => x.id === r.payId);
    openSheet(`<div class="row between"><b class="big">${inr(r.amount)}</b><span class="spill ok">${t(r.type === 'revenue' ? 'Client Income' : 'Loan / own money')}</span></div>
      ${kv([[t(r.type === 'revenue' ? 'Client' : 'Lent by'), `<a href="#/person/${pr.id}">${esc(pr.name)}</a>`], [t('Site'), `<a href="#/site/${r.pid}/funds">${esc(proj(r.pid).name)}</a>`], [t('Date'), dFmt(r.date)], [t('Payment mode'), esc(t(r.mode))], r.ref && ['Reference / UTR', esc(r.ref)], r.note && [t('Notes'), `<span class="pre">${esc(r.note)}</span>`]])}
      ${pay ? `<p class="note">${icon('info', 14)} ${t('This loan was recorded with a payment. Change the payment to change it.')}</p><button class="btn ghost block" data-go="#/payment/${pay.id}">${t('Open the payment')}</button>` : entryBtns('receipt', r.id)}${pendingTag(r.id)}`, { title: t('Funds received') });
  }
  const entryBtns = (kind, id) => `<div class="two entry-btns"><button class="btn ghost" data-go="#/edit/${kind}/${id}">${icon('edit', 16)} ${t('Edit')}</button><button class="btn ghost del" data-act="entry-del" data-kind="${kind}" data-id="${id}">${icon('trash', 16)} ${t('Delete')}</button></div>`;
  const PAY_KIND = { supplier: 'supplier-payment', expense: 'expense', salary: 'worker-payment', advance: 'worker-payment', wages: 'wages' };

  // ---------- finance ----------
  function periodRange(kind) {
    if (kind === 'month') { const m = TODAY.slice(0, 7); const pm = addDays(m + '-01', -1).slice(0, 7); return { cur: { from: m + '-01', to: TODAY }, prev: { from: pm + '-01', to: pm + '-31' }, label: `${MONTHS[+m.slice(5) - 1]} ${m.slice(0, 4)}`, prevLabel: 'last month' }; }
    if (kind === 'year') { const y = TODAY.slice(0, 4); return { cur: { from: y + '-01-01', to: TODAY }, prev: { from: (y - 1) + '-01-01', to: (y - 1) + TODAY.slice(4) }, label: `1 Jan – ${dShort(TODAY)} ${y}`, prevLabel: 'same period last year' }; }
    return { cur: { from: ui.finFrom, to: ui.finTo }, prev: null, label: `${dFmt(ui.finFrom)} – ${dFmt(ui.finTo)}` };
  }
  function vFinance() {
    const pr = periodRange(ui.finPeriod); const pid = ui.finSite || null;
    const inC = fundsIn(pid, pr.cur).total; const outC = cashOut(pid, pr.cur);
    const inP = pr.prev ? fundsIn(pid, pr.prev).total : 0; const outP = pr.prev ? cashOut(pid, pr.prev) : 0;
    const chg = (a, b, upIsGood = true) => (b ? `<span class="chg ${(a >= b) === upIsGood ? 'good' : 'bad'}">${icon(a >= b ? 'up' : 'down', 14)}${Math.abs(Math.round(((a - b) / b) * 100))}%</span>` : '');
    const c = costs(pid, pr.cur); const other = c.total - c.materials - c.labour;
    const parts = [{ v: c.materials, color: '#2F6BFF', label: t('Materials') }, { v: c.labour, color: '#4CC21F', label: t('Labour') }, { v: other, color: '#8B5CF6', label: 'Others' }];
    return {
      nav: 'more', html: `${topbar(t('Financial Overview'))}
      <div class="body">${chips('fin-period', [['month', t('This Month')], ['year', t('This Year')], ['custom', t('Custom')]], ui.finPeriod)}
      ${ui.finPeriod === 'custom' ? `<div class="two">${field('From', inp('finFrom', 'date', ui.finFrom, 'data-bind="finFrom"'))}${field('To', inp('finTo', 'date', ui.finTo, 'data-bind="finTo"'))}</div>` : ''}
      <div class="row between filter-row">${sel('finSite', siteOptions(true), ui.finSite, 'data-bind="finSite" class="mini" aria-label="Filter by site"')}<span class="muted small">${pr.label}</span></div>
      <div class="fin fin-in"><span class="fin-ic">${icon('rupee', 26)}</span><div><b>${inr(inC)}</b><span>${t('Total Income')}</span></div>${chg(inC, inP)}</div>
      <div class="fin fin-out"><span class="fin-ic">${icon('receipt', 26)}</span><div><b>${inr(outC)}</b><span>${t('Total Expenses')}</span></div>${chg(outC, outP, false)}</div>
      <div class="fin fin-net"><span class="fin-ic">${icon('trophy', 26)}</span><div><b>${inr(inC - outC)}</b><span>${t('Net Cash Flow')}</span></div></div>
      ${pr.prev ? `<p class="muted small">Change compared with ${pr.prevLabel}.</p>` : ''}
      <div class="card donut-card">${donut(parts)}<ul class="legend">${parts.map((p) => `<li><i style="background:${p.color}"></i>${p.label}<b>${pct(p.v, c.total)}%</b></li>`).join('')}</ul></div>
      <div class="card">${sectionHead('Costs incurred in this period')}${kv(LIST.categories.map((ct) => [catName(ct.id), inr(c[ct.id])]).concat([[t('Total'), inr(c.total), 'tot']]))}
      <p class="muted small">Received and paid are cash movements. Costs incurred count materials when delivered and wages when earned.</p></div></div>`,
    };
  }

  // ---------- fund utilization ----------
  const SPLIT_COLORS = ['#2F6BFF', '#C8E62E', '#F59E0B', '#8B5CF6', '#14B8A6', '#EC4899'];
  function vFunds() {
    const pid = pickSite('fundsSite'); const s = projectStats(pid);
    const pays = byP('payments', pid).filter((x) => (x.funding || []).length);
    const sel0 = (ui.fundsPay && pays.find((p) => p.id === ui.fundsPay)) || pays.slice().reverse().find((p) => (p.funding || []).length > 1) || pays[pays.length - 1];
    const tot = sel0 ? sel0.amount : 0;
    return {
      nav: 'more', html: `${topbar(t('Fund Utilization'))}
      <div class="body">${sel('fundsSite', siteOptions(false), pid, 'data-bind="fundsSite" class="mini wide" aria-label="Site"')}
      <div class="two fu-top"><div class="fu-t"><span class="fu-ic">${icon('users', 30)}</span><small>${t('Total Amount')}</small><b>${inr(s.received)}</b></div>
        <div class="fu-t g"><span class="fu-ic">${icon('users', 30)}</span><small>${t('Available')}</small><b>${inr(s.available)}</b></div></div>
      ${sectionHead(t('Expense Allocation'))}
      ${sel0 ? `<div class="card alloc"><div class="alloc-h"><div><b>${inr(tot)}</b><span>${esc(sel0.kind === 'supplier' ? 'Payment to ' + supplier(sel0.sid).name : sel0.desc || catName(sel0.cat))}</span><small>${dFmt(sel0.date)} · Paid by ${esc(person(sel0.paidBy).name)}</small></div>
        <button class="icon-btn" data-act="edit-alloc" data-id="${sel0.id}" aria-label="Edit allocation">${icon('edit', 20)}</button></div>
        ${(sel0.funding || []).map((f, i) => `<div class="alloc-r"><i style="background:${SPLIT_COLORS[i % SPLIT_COLORS.length]}"></i><span>${esc(person(f.person).name)}</span><b>${inr(f.amount)}</b><em>${pct(f.amount, tot)}%</em></div>`).join('')}</div>` : empty('No payments yet.')}
      <div id="alloc-ok"></div>
      ${sectionHead('Individual balances')}
      <div class="card list">${projectPeople(pid).map((pr) => personRow(pr, pid)).join('')}</div>
      ${sectionHead('Recent allocations')}
      <div class="card list">${pays.slice(-12).reverse().map((p) => `<button class="li" data-act="pick-alloc" data-id="${p.id}"><span class="li-main"><b>${inr(p.amount)} · ${esc(p.kind === 'supplier' ? supplier(p.sid).name : p.wid ? worker(p.wid).name : catName(p.cat))}</b><span>${dFmt(p.date)} · ${fundNames(p)}</span></span><span class="stack">${(p.funding || []).map((f) => face(person(f.person).name, 26)).join('')}</span></button>`).join('')}</div>
      <button class="btn green block" data-go="#/new/receipt?site=${pid}">${icon('plus', 20)} ${t('Receive Funds')}</button></div>`,
    };
  }
  function vPayment(id) {
    const p = db.payments.find((x) => x.id === id); if (!p) return vNotFound();
    const kindL = { supplier: 'Supplier payment', salary: 'Wages', wages: 'Daily Wages', advance: 'Salary advance', expense: 'Expense' }[p.kind]; const crew = p.kind === 'wages' ? dayCrew(p) : [];
    return {
      nav: 'more', html: `${topbar(kindL)}<div class="body"><div class="card"><div class="pay-amt">${inr(p.amount)}</div><p class="muted center">${esc(p.desc || '')}</p>
      ${kv([[t('Site'), `<a href="#/site/${p.pid}/expenses">${esc(proj(p.pid).name)}</a>`], [t('Date'), dFmt(p.date)], [t('Category'), catName(p.cat)],
        p.vehicle ? [t('Equipment / vehicle'), esc(p.vehicle)] : null,
        p.paidTo ? [t('Paid to'), `<b>${esc(p.paidTo)}</b>${p.paidToInfo ? `<br><span class="muted small">${esc(p.paidToInfo)}</span>` : ''}`, 'hl'] : null,
        p.notes ? [t('Additional details'), `<span class="pre">${esc(p.notes)}</span>`] : null,
        p.sid ? [t('Supplier'), `<a href="#/supplier/${p.sid}">${esc(supplier(p.sid).name)}</a>`] : null,
        p.wid ? [t('Worker'), `<a href="#/worker/${p.wid}">${esc(worker(p.wid).name)}</a>`] : null,
        [t('Payment mode'), esc(p.mode)], p.ref ? ['Reference', esc(p.ref)] : null, p.opening ? [t('Type'), t('Opening figures')] : null, p.paidBy && !p.common ? [t('Paid by'), esc(person(p.paidBy).name)] : null,
        p.common ? [t('Paid from'), t('Common project fund')] : null])}${pendingTag(p.id)}</div>
      ${crew.length ? `<div class="card list">${sectionHead(`${t('Workers')} <span class="muted small">${crew.length}</span>`)}${crew.map((a) => { const w = worker(a.wid); return `<button class="li act" data-go="#/worker/${w.id}">${wface(w, 30)}<span class="li-main"><b>${esc(w.name)}</b><span>${esc(w.trade)}</span></span>${a.amt ? `<span class="li-amt">${inr(a.amt)}</span>` : ''}</button>`; }).join('')}</div>
        <button class="btn ghost block" data-go="#/wages?site=${p.pid}&date=${p.date}">${icon('edit', 16)} ${t('Edit wages')}</button>` : ''}
      ${p.opening ? `<button class="btn ghost block" data-go="#/opening/${p.pid}">${icon('edit', 16)} ${t('Opening figures')}</button>` : p.kind === 'wages' ? '' : p.rid && db.materialReceipts.some((x) => x.id === p.rid) ? entryBtns('material', p.rid) : entryBtns(PAY_KIND[p.kind], p.id)}
      ${p.common ? '' : `<div class="card">${sectionHead(t('Whose Fund'), `<button class="link" data-act="edit-alloc" data-id="${p.id}">${icon('edit', 14)} Edit</button>`)}
        ${(p.funding || []).map((f, i) => `<div class="alloc-r"><i style="background:${SPLIT_COLORS[i % SPLIT_COLORS.length]}"></i><span>${esc(person(f.person).name)}</span><b>${inr(f.amount)}</b><em>${pct(f.amount, p.amount)}%</em></div>`).join('')}
        ${p.paidBy && !(p.funding || []).some((f) => f.person === p.paidBy) ? `<p class="note">${icon('info', 14)} Paid by ${esc(person(p.paidBy).name)} using another person's fund.</p>` : ''}</div>`}
      ${p.attachment ? `<div class="card">${p.kind === 'wages' ? sectionHead(t('GPay screenshot')) : ''}<button class="att-btn" data-act="pay-shot" data-id="${p.id}" aria-label="Open the attached photo">${fileImg(p.attachment, 'att', 'Attached photo')}</button></div>` : ''}</div>`,
    };
  }

  // ---------- workers ----------
  function vWorkers() {
    const site = ui.workersSite; const q = ui.workersQuery.trim().toLowerCase();
    const list = db.workers.filter((w) => (!site || currentSite(w.id) === site) && (!q || (w.name + w.trade).toLowerCase().includes(q)));
    const statuses = list.map((w) => { const cs = currentSite(w.id); return cs ? attOn(w.id, cs, TODAY) : null; });
    const assigned = list.map((w) => !!currentSite(w.id));
    const present = statuses.filter((a) => a && a.status !== 'absent').length; const absent = statuses.filter((a) => a && a.status === 'absent').length;
    const nm = statuses.filter((a, i) => !a && assigned[i]).length;
    return {
      nav: 'more', html: `${topbar(t('Workers'), { actions: `<button class="icon-btn w" data-go="#/new/worker" aria-label="${t('Add Worker')}">${icon('plus')}</button>` })}
      <div class="body">${chips('workers-site', [['', t('All')]].concat(activeProjects().map((p) => [p.id, p.name.split(' ').slice(0, 2).join(' ')])), site)}
      <div class="w-stats"><div class="ws b"><span class="ws-ic blue">${icon('users', 22)}</span><b>${list.length}</b><small>${t('Total')}</small></div>
        <div class="ws g"><span class="ws-ic green">${icon('check', 22)}</span><b>${present}</b><small>${t('Present')}</small></div>
        <div class="ws o"><span class="ws-ic orange">${icon('clock', 22)}</span><b>${absent + nm}</b><small>${t('Absent')}${nm ? ` / ${t('Not marked')}` : ''}</small></div></div>
      <label class="search">${icon('search', 18)}<input type="search" data-bind="workersQuery" value="${esc(ui.workersQuery)}" placeholder="Search workers" aria-label="Search workers"></label>
      <div class="card list">${list.map((w, i) => `<button class="li" data-go="#/worker/${w.id}">${wface(w, 32)}<span class="li-main"><b>${esc(w.name)}</b><span>${t('Daily Wage')}: ${inr(w.wage)}</span><span class="li-meta">${esc(w.trade)} · ${currentSite(w.id) ? esc(proj(currentSite(w.id)).name) : 'Not assigned'}${pendingTag(w.id)}</span></span>${currentSite(w.id) ? statusPill(statuses[i]) : ''}</button>`).join('') || empty('No workers found.', 'users')}</div>
      ${site ? `<div class="sticky-cta"><button class="btn primary block" data-go="#/wages?site=${site}">${icon('users', 18)} ${t('Wages')} – ${esc(proj(site).name)}</button></div>` : ''}</div>`,
    };
  }
  function vWorker(id) {
    const w = db.workers.find((x) => x.id === id); if (!w) return vNotFound();
    const cs = currentSite(id); const sites = [...new Set(db.assignments.filter((a) => a.wid === id).map((a) => a.pid))];
    const all = { days: 0, earned: 0, salary: 0, advances: 0, recovered: 0, advBal: 0, due: 0 };
    for (const pid of sites) { const l = workerLedger(id, pid); for (const k in all) all[k] += l[k]; }
    const m = ui.workerMonth; const months = [...new Set(db.attendance.filter((a) => a.wid === id).map((a) => a.date.slice(0, 7)).concat(m))].sort();
    const att = db.attendance.filter((a) => a.wid === id && a.date.startsWith(m));
    const first = new Date(D(m + '-01')).getUTCDay(); const dim = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate();
    const cells = []; for (let i = 0; i < first; i++) cells.push('<span></span>');
    for (let d = 1; d <= dim; d++) { const ds = `${m}-${pad(d)}`; const a = att.find((x) => x.date === ds); cells.push(`<span class="cd ${a ? a.status : ds > TODAY ? 'fut' : 'off'}" title="${ds}${a ? ': ' + a.status : ''}">${d}</span>`); }
    const pays = db.payments.filter((p) => p.wid === id).slice().reverse();
    const adj = db.adjustments.filter((a) => a.wid === id);
    return {
      nav: 'more', html: `${topbar(t('Worker'))}<div class="body">
      <div class="card w-head"><label class="w-photo-edit" title="${w.photo ? 'Change photo' : 'Add photo'}">${wface(w, 48)}<span class="wpe-ic">${icon('camera', 14)}</span><input type="file" accept="image/*" data-wphoto="${w.id}" aria-label="${w.photo ? 'Change photo' : 'Add photo'}"></label><div><h2>${esc(w.name)}</h2><p class="muted">${esc(w.trade)} · ${inr(w.wage)}/day</p><p class="muted small">${icon('pin', 12)} ${esc(w.from || '')} · Joined ${dFmt(w.joined)}</p>
        <p class="small">${cs ? `Working at <a href="#/site/${cs}/labour">${esc(proj(cs).name)}</a>` : 'Not assigned to a site'}</p></div>
        ${w.phone ? `<a class="icon-btn call" href="tel:${w.phone.replace(/\s/g, '')}" aria-label="Call ${esc(w.name)}">${icon('phone', 18)}</a>` : ''}</div>
      <div class="grid3"><div class="mini-s"><small>Days worked</small><b>${num(all.days, 1)}</b></div><div class="mini-s"><small>${t('Earned')}</small><b>${inrK(all.earned)}</b></div><div class="mini-s"><small>${t('Paid')}</small><b>${inrK(all.salary + all.advances)}</b></div>
        <div class="mini-s"><small>${t('Advance')} given</small><b>${inr(all.advances)}</b></div><div class="mini-s o"><small>${t('Advance balance')}</small><b>${inr(all.advBal)}</b></div><div class="mini-s r"><small>${t('Wages due')}</small><b>${inr(all.due)}</b></div></div>
      <div class="${all.due > 0 ? 'two' : ''}">${cs ? `${all.due > 0 ? `<button class="btn primary" data-go="#/new/worker-payment?worker=${id}&kind=salary">${t('Pay Worker')}</button>` : ''}<button class="btn ghost${all.due > 0 ? '' : ' block'}" data-go="#/new/worker-payment?worker=${id}&kind=advance">Give ${t('Advance')}</button>` : ''}</div>
      ${chips('worker-tab', [['att', 'Attendance'], ['pay', 'Payments']], ui.workerTab)}
      ${ui.workerTab === 'att' ? `<div class="card"><div class="row between">${sel('workerMonth', months.map((x) => [x, mLabel(x)]), m, 'data-bind="workerMonth" class="mini" aria-label="Month"')}<span class="small muted">${num(sum(att, (a) => (a.status === 'present' ? 1 : a.status === 'half' ? 0.5 : 0)), 1)} days · ${inr(sum(att, (a) => a.wage + (a.amt || 0)))}</span></div>${att.some((a) => a.day && !a.amt) ? `<p class="hint">${t('Some days were paid as one total for the group, so no amount is shown for this worker.')}</p>` : ''}
        <div class="cal-h">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((x) => `<span>${x}</span>`).join('')}</div><div class="cal">${cells.join('')}</div>
        <div class="cal-legend"><span><i class="present"></i>${t('Present')}</span><span><i class="half"></i>${t('Half day')}</span><span><i class="absent"></i>${t('Absent')}</span><span><i class="off"></i>Holiday/Sunday</span></div></div>`
        : `<div class="card list">${pays.map((p) => `<button class="li" data-go="#/payment/${p.id}"><span class="li-ic tone-${p.kind === 'advance' ? 'orange' : 'purple'}">${icon(p.kind === 'advance' ? 'wallet' : 'rupee', 18)}</span><span class="li-main"><b>${p.kind === 'advance' ? 'Advance' : 'Wages'}</b><span>${esc(p.desc)}</span><span class="li-meta">${dFmt(p.date)} · ${esc(proj(p.pid).name)}${pendingTag(p.id)}</span></span><span class="li-amt">${inr(p.amount)}</span></button>`).join('')}
          ${adj.length ? `<div class="li static"><span class="li-main"><b>Advance recovered from wages</b><span>${adj.length} deductions</span></span><span class="li-amt">${inr(sum(adj, (a) => a.amount))}</span></div>` : ''}</div>`}
      <button class="btn ghost block" data-act="export" data-r="worker" data-id="${id}">${icon('download', 18)} Worker payment report</button></div>`,
    };
  }

  // ---------- suppliers ----------
  function vSuppliers() {
    const rows = db.suppliers.map((s) => { let pu = 0, pa = 0; for (const p of db.projects) { const x = supplierStats(s.id, p.id); pu += x.purchases; pa += x.paid; } return { s, pu, pa, due: pu - pa }; });
    return {
      nav: 'more', html: `${topbar(t('Suppliers'), { actions: `<button class="icon-btn w" data-go="#/new/supplier" aria-label="${t('Add Supplier')}">${icon('plus')}</button>` })}
      <div class="body"><div class="stat-card orange wide"><small>Total ${t('Outstanding').toLowerCase()}</small><b>${inr(sum(rows, (r) => r.due))}</b><span>Purchases ${inrK(sum(rows, (r) => r.pu))} · Paid ${inrK(sum(rows, (r) => r.pa))}</span></div>
      <div class="card list">${rows.map(({ s, pu, due }) => `<button class="li" data-go="#/supplier/${s.id}">${avatar(s.name, 42)}<span class="li-main"><b>${esc(s.name)}</b><span>${esc(s.deals || '')}</span><span class="li-meta">Purchases ${inrK(pu)}${pendingTag(s.id)}</span></span><span class="li-amt ${due > 0 ? 'neg' : ''}"><small>${t('Outstanding')}</small>${inr(due)}</span></button>`).join('')}</div>
      <button class="btn ghost block" data-act="export" data-r="suppliers">${icon('download', 18)} Supplier outstanding report</button></div>`,
    };
  }
  function vSupplier(id) {
    const s = db.suppliers.find((x) => x.id === id); if (!s) return vNotFound();
    const bills = db.materialReceipts.filter((m) => m.sid === id); const pays = db.payments.filter((p) => p.kind === 'supplier' && p.sid === id);
    const ledger = [...bills.map((b) => ({ date: b.date, ts: b._ts, d: b.amount, c: 0, label: `${mat(b.items[0].mat).short}${b.items[0].qty ? ' ' + qtyFmt(b.items[0].qty, b.items[0].unit) : ''}${b.invoice ? ' · ' + b.invoice : ''}`, pid: b.pid, id: b.id, act: 'mr-detail' })),
      ...pays.map((p) => ({ date: p.date, ts: p._ts, d: 0, c: p.amount, label: `Payment · ${p.mode}`, pid: p.pid, id: p.id, go: `#/payment/${p.id}` }))].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.d ? -1 : 1));
    let bal = 0; for (const l of ledger) { bal += l.d - l.c; l.bal = bal; }
    const bySite = db.projects.map((p) => ({ p, ...supplierStats(id, p.id) })).filter((x) => x.purchases > 0);
    return {
      nav: 'more', html: `${topbar(t('Supplier'))}<div class="body">
      <div class="card w-head">${avatar(s.name, 56)}<div><h2>${esc(s.name)}</h2><p class="muted small">${esc(s.contact || '')} · ${esc(s.address || '')}</p><p class="muted small">GSTIN ${esc(s.gstin || '—')}</p></div>${s.phone ? `<a class="icon-btn call" href="tel:${s.phone.replace(/\s/g, '')}" aria-label="Call">${icon('phone', 18)}</a>` : ''}</div>
      <div class="grid3"><div class="mini-s"><small>Purchases</small><b>${inrK(sum(bySite, (x) => x.purchases))}</b></div><div class="mini-s"><small>${t('Paid')}</small><b>${inrK(sum(bySite, (x) => x.paid))}</b></div><div class="mini-s r"><small>${t('Outstanding')}</small><b>${inr(bal)}</b></div></div>
      <div class="card">${sectionHead('Site-wise')}<table class="tbl"><thead><tr><th>Site</th><th class="r">Purchases</th><th class="r">Due</th></tr></thead><tbody>${bySite.map((x) => `<tr><td>${esc(x.p.name)}</td><td class="r">${inr(x.purchases)}</td><td class="r ${x.due > 0 ? 'neg' : ''}">${inr(x.due)}</td></tr>`).join('')}</tbody></table></div>
      ${bal > 0 ? `<button class="btn green block" data-go="#/new/supplier-payment?supplier=${id}">${icon('rupee', 18)} ${t('Pay Supplier')}</button>` : ''}
      ${sectionHead('Ledger')}<div class="card list">${ledger.slice().reverse().slice(0, 40).map((l) => `<button class="li" ${l.act ? `data-act="${l.act}" data-id="${l.id}"` : `data-go="${l.go}"`}><span class="li-main"><b>${esc(l.label)}</b><span class="li-meta">${dFmt(l.date)} · ${esc(proj(l.pid).name)}${pendingTag(l.id)}</span></span><span class="li-amt"><span class="${l.d ? '' : 'pos'}">${l.d ? inr(l.d) : '−' + inr(l.c)}</span><small>Bal ${inr(l.bal)}</small></span></button>`).join('')}</div></div>`,
    };
  }

  // ---------- people ----------
  function vPeople() {
    const rows = db.people.map((p) => { let rc = 0, us = 0; for (const pr of db.projects) { const f = personFunds(p.id, pr.id); rc += f.received; us += f.used; } return { p, rc, us }; });
    return {
      nav: 'more', html: `${topbar(t('Contributors'), { actions: `<button class="icon-btn w" data-go="#/new/person" aria-label="${t('Add Person')}">${icon('plus')}</button>` })}
      <div class="body"><p class="muted small">Everyone whose money is used on a site: partners' loans and clients' stage payments.</p>
      <div class="card list">${rows.map(({ p, rc, us }) => `<button class="li" data-go="#/person/${p.id}">${face(p.name, 32)}<span class="li-main"><b>${esc(p.name)}</b><span>${esc(p.role)} · ${t('Received')} ${inrK(rc)}</span>${bar(pct(us, rc), '', true)}</span><span class="li-amt"><small>${t('Balance')}</small>${inr(rc - us)}</span></button>`).join('')}</div></div>`,
    };
  }
  function vPerson(id) {
    const p = db.people.find((x) => x.id === id); if (!p) return vNotFound();
    const sites = db.projects.map((pr) => ({ pr, ...personFunds(id, pr.id) })).filter((x) => x.received || x.used);
    const tx = [...db.receipts.filter((r) => r.person === id).map((r) => ({ date: r.date, amt: r.amount, label: `${r.type === 'revenue' ? 'Client payment' : 'Loan'} · ${r.note || ''}`, pid: r.pid, id: r.id, act: r.opening ? '' : 'rc-detail', go: r.opening ? `#/opening/${r.pid}` : '' })),
      ...db.payments.flatMap((pay) => (pay.funding || []).filter((f) => f.person === id).map((f) => ({ date: pay.date, amt: -f.amount, label: pay.kind === 'supplier' ? `Used: ${supplier(pay.sid).name}` : pay.wid ? `Used: wages – ${worker(pay.wid).name}` : `Used: ${pay.desc}`, pid: pay.pid, id: pay.id, go: `#/payment/${pay.id}` })))].sort((a, b) => (a.date < b.date ? 1 : -1));
    return {
      nav: 'more', html: `${topbar(esc(p.name), { sub: esc(p.role) })}<div class="body">
      <div class="grid3"><div class="mini-s"><small>${t('Received')}</small><b>${inrK(sum(sites, (x) => x.received))}</b></div><div class="mini-s"><small>${t('Used')}</small><b>${inrK(sum(sites, (x) => x.used))}</b></div><div class="mini-s g"><small>${t('Balance')}</small><b>${inrK(sum(sites, (x) => x.balance))}</b></div></div>
      <div class="card">${sectionHead('Site-wise')}<table class="tbl"><thead><tr><th>Site</th><th class="r">${t('Received')}</th><th class="r">${t('Used')}</th><th class="r">${t('Balance')}</th></tr></thead><tbody>${sites.map((x) => `<tr><td>${esc(x.pr.name)}</td><td class="r">${inrK(x.received)}</td><td class="r">${inrK(x.used)}</td><td class="r">${inr(x.balance)}</td></tr>`).join('')}</tbody></table></div>
      ${sectionHead('Transactions')}<div class="card list">${tx.slice(0, 40).map((x) => `<button class="li" ${x.go ? `data-go="${x.go}"` : `data-act="${x.act}" data-id="${x.id}"`}><span class="li-main"><b>${esc(x.label)}</b><span class="li-meta">${dFmt(x.date)} · ${esc(proj(x.pid).name)}${pendingTag(x.id)}</span></span><span class="li-amt ${x.amt > 0 ? 'pos' : ''}">${x.amt > 0 ? '+' : '−'}${inr(Math.abs(x.amt))}</span></button>`).join('')}</div>
      ${tx.length > 40 ? `<p class="muted small center">Showing latest 40 of ${tx.length}.</p>` : ''}</div>`,
    };
  }

  // ---------- reports ----------
  // ---------- Reports date range: every figure, chart and download on Reports covers only entries dated in the range ----------
  const DATED = ['materialReceipts', 'attendance', 'payments', 'adjustments', 'receipts'];
  function repRange() {
    const m0 = TODAY.slice(0, 7) + '-01';
    if (ui.rp === 'month') return { from: m0, to: TODAY };
    if (ui.rp === 'last') { const end = addDays(m0, -1); return { from: end.slice(0, 7) + '-01', to: end }; }
    if (ui.rp === 'year') return { from: TODAY.slice(0, 4) + '-01-01', to: TODAY };
    if (ui.rp === 'custom' && (ui.rFrom || ui.rTo)) return { from: ui.rFrom || '', to: ui.rTo || '' };
    return null;
  }
  const rangeLabel = (r) => (!r ? t('All dates') : r.from && r.to ? `${dFmt(r.from)} – ${dFmt(r.to)}` : r.from ? `${t('From')} ${dFmt(r.from)}` : `${t('Up to')} ${dFmt(r.to)}`);
  // run fn on a copy of the data that holds only the entries dated inside the range
  function withRange(r, fn) {
    if (!r) return fn();
    const full = db; db = { ...full }; for (const tb of DATED) db[tb] = full[tb].filter((x) => inRange(x.date, r)); memo.clear();
    try { return fn(); } finally { db = full; memo.clear(); }
  }
  function rangeCard(r) {
    return `<div class="card rng-card"><div class="rng-h">${icon('calendar', 16)}<b>${t('Date range')}</b><span class="muted small">${rangeLabel(r)}</span></div>
      ${chips('rep-range', [['all', t('All dates')], ['month', t('This Month')], ['last', t('Last Month')], ['year', t('This Year')]], ui.rp)}
      <div class="two rng-dates"><label class="field"><span class="lbl">${t('From')}</span><input type="date" data-rdate="from" value="${r ? r.from : ''}" max="${TODAY}" aria-label="${t('From')}"></label>
        <label class="field"><span class="lbl">${t('To')}</span><input type="date" data-rdate="to" value="${r ? r.to : ''}" max="${TODAY}" aria-label="${t('To')}"></label></div>
      ${r ? `<p class="muted small rng-note">${t('Only entries dated in this range are counted, including dues and balances.')}</p>` : ''}</div>`;
  }
  function vReports() {
    const tab = ui.reportTab; const rng = repRange();
    if (tab === 'other') return reportsView(tab, rng);
    return withRange(rng, () => reportsView(tab, rng));
  }
  function reportsView(tab, rng) {
    let body = '';
    const rMonths = (start, end) => (rng ? monthsBetween((rng.from || start).slice(0, 7), (rng.to || end).slice(0, 7)).slice(-12) : null);
    if (tab === 'site') {
      const pid = pickSite('reportSite'); const s = projectStats(pid); const p = s.p;
      body = `${sel('reportSite', siteOptions(false), pid, 'data-bind="reportSite" class="mini wide" aria-label="Site"')}
        <div class="card">${sectionHead(esc(p.name))}${kv([[t('Total Amount') + ' received', inr(s.received)], ['  of which client revenue', inr(s.revenue)], ['  of which partner loans', inr(s.investment)], [rng ? 'Cost in this range' : t('Cost to date'), inr(s.cost)], ['Cash paid out', inr(s.paid)], [t('Available'), inr(s.available), 'hl'], ['Supplier outstanding', inr(s.supDue)], [t('Wages due'), inr(s.wageDue)]])}</div>
        <div class="card">${sectionHead('Where the money went')}${LIST.categories.map((ct) => `<div class="bva"><div class="row between"><span>${catName(ct.id)}</span><b>${inr(s.costs[ct.id])}</b></div>${bar(pct(s.costs[ct.id], s.cost), ct.color, true)}</div>`).join('')}</div>
        <div class="card">${sectionHead('Contributions & utilization')}<table class="tbl"><thead><tr><th>Person</th><th class="r">${t('Received')}</th><th class="r">${t('Used')}</th><th class="r">${t('Balance')}</th></tr></thead><tbody>${projectPeople(pid).map((pr) => { const f = personFunds(pr.id, pid); return `<tr><td>${esc(pr.name)}</td><td class="r">${inrK(f.received)}</td><td class="r">${inrK(f.used)}</td><td class="r">${inr(f.balance)}</td></tr>`; }).join('')}</tbody></table></div>
        <div class="card">${sectionHead('Supplier outstanding')}<table class="tbl"><tbody>${db.suppliers.map((sp) => ({ sp, ...supplierStats(sp.id, pid) })).filter((x) => x.purchases).map((x) => `<tr><td>${esc(x.sp.name)}</td><td class="r ${x.due > 0 ? 'neg' : ''}">${inr(x.due)}</td></tr>`).join('')}</tbody></table></div>`;
    } else if (tab === 'expenses') {
      const pid = ui.expSite || null; const c = costs(pid);
      const months = rMonths(TODAY, TODAY) || monthsBetween(addDays(TODAY, -160).slice(0, 7), TODAY.slice(0, 7)).slice(-6);
      body = `${sel('expSite', siteOptions(true), ui.expSite, 'data-bind="expSite" class="mini wide" aria-label="Site"')}
        <div class="card donut-card">${donut(LIST.categories.map((ct) => ({ v: c[ct.id], color: ct.color })))}<ul class="legend">${LIST.categories.map((ct) => `<li><i style="background:${ct.color}"></i>${catName(ct.id)}<b>${pct(c[ct.id], c.total)}%</b></li>`).join('')}</ul></div>
        <div class="card">${kv(LIST.categories.map((ct) => [catName(ct.id), inr(c[ct.id])]).concat([[t('Total Expenses'), inr(c.total), 'tot']]))}<p class="muted small">${rangeLabel(rng)}</p></div>
        <div class="card">${sectionHead('Monthly cost')}${barChart(months.map((m) => ({ label: MONTHS[+m.slice(5) - 1], v: costs(pid, { from: m + '-01', to: m + '-31' }).total })))}</div>`;
    } else if (tab === 'pnl') {
      const pid = pickSite('pnlSite', (x) => x.status === 'completed'); const r = pnl(pid); const p = r.p;
      const pEnd = p.status === 'completed' ? p.actualEnd : TODAY;
      const months = p.start <= TODAY ? (rMonths(p.start, pEnd) || monthsBetween(p.start, pEnd).slice(-6)) : [];
      body = `${sel('pnlSite', siteOptions(false), pid, 'data-bind="pnlSite" class="mini wide" aria-label="Site"')}
        <div class="card"><h2 class="h2">${rng ? `${t('Profit & Loss')} – ${rangeLabel(rng)}` : p.status === 'completed' ? t('Final Project Profit & Loss') : 'Profit & Loss (draft)'}</h2>
          <div class="pl-line"><span class="pl-ic up">${icon('up', 22)}</span><div><b>${inr(r.revenue)}</b><span>${t('Total Income')}</span></div></div>
          <div class="pl-line"><span class="pl-ic dn">${icon('down', 22)}</span><div><b class="neg">${inr(r.finalCost)}</b><span>${t('Total Expenses')}</span></div></div>
          <div class="pl-line win ${r.profit >= 0 ? '' : 'loss'}"><span class="pl-ic tr">${icon('trophy', 24)}</span><div><b>${inr(r.profit)}</b><span>${r.profit >= 0 ? t('Profit') : t('Loss')}${p.status === 'completed' ? '' : ' so far'}</span></div></div>
          ${months.length ? '' : empty('No costs recorded yet.', 'trend')}${barChart(months.map((m) => ({ label: MONTHS[+m.slice(5) - 1], v: costs(pid, { from: m + '-01', to: m + '-31' }).total })))}</div>
        <div class="card">${sectionHead('Statement')}${pnlStatement(pid)}</div>`;
    } else {
      const rpt = (r, ic, title, sub) => `<div class="rpt"><span class="li-ic tone-blue">${icon(ic, 20)}</span><div class="grow"><b>${title}</b><span>${sub}</span></div>${SHOW_EXCEL ? `<button class="mini-btn" data-act="export-x" data-r="${r}" aria-label="${title} – Excel">${icon('sheet', 16)} Excel</button>` : ''}<button class="mini-btn" data-act="export-p" data-r="${r}" aria-label="${title} – PDF">${icon('printer', 16)} PDF</button></div>`;
      body = `<div class="card">${rpt('suppliers', 'truck', 'Supplier outstanding', 'Purchases, payments and dues by site')}${rpt('workers', 'users', 'Worker payments', 'Days, wages, advances and dues')}${rpt('funds', 'split', 'Fund utilization', 'Each person’s money received, used and left')}${rpt('materials', 'cart', 'Material purchases', 'Site-wise and date-wise register')}${rpt('budget', 'target', 'Budget vs actual', 'All sites, by category')}</div>`;
    }
    return {
      nav: 'reports', html: `${topbar(t('Reports'), { backBtn: false, lead: 'barchart', actions: tab !== 'other' ? `<button class="icon-btn w" data-act="export-tab" aria-label="${t('Download Report')}">${icon('download')}</button>` : '' })}
      <div class="body">${chips('report-tab', [['site', t('Site-wise')], ['expenses', t('Expenses')], ['pnl', t('Profit & Loss')], ['other', t('More')]], tab)}${rangeCard(rng)}${body}
      ${tab !== 'other' ? `<button class="btn primary block" data-act="export-tab">${icon('download', 18)} ${t('Download Report')}</button>` : ''}</div>`,
    };
  }

  // ---------- misc screens ----------
  function vMore() {
    const it = (go, ic, label, sub, tone) => `<button class="li" data-go="${go}"><span class="li-ic tone-${tone}">${icon(ic, 20)}</span><span class="li-main"><b>${label}</b><span>${sub}</span></span>${icon('chevron', 18, 'muted')}</button>`;
    return {
      nav: 'more', html: `${topbar(t('Menu'))}<div class="body">
      <div class="card list">${it('#/materials', 'cart', t('Materials'), 'Receipts, quantities and rates', 'orange')}${it('#/workers', 'hardhat', t('Workers'), 'Attendance, wages and advances', 'purple')}
      ${it('#/suppliers', 'truck', t('Suppliers'), 'Purchases, payments and dues', 'green')}${it('#/people', 'users', t('Contributors'), 'Partners and clients', 'blue')}</div>
      <div class="card list">${it('#/funds', 'split', t('Fund Utilization'), 'Whose money paid for what', 'green')}${it('#/finance', 'pie', t('Financial Overview'), 'Money in and out by period', 'blue')}
      ${it('#/activity', 'clock', t('Recent Activity'), 'Every entry, newest first', 'orange')}${it('#/notifications', 'bell', t('Notifications'), `${notifications().length} alerts`, 'purple')}</div>
      <div class="card list">${it('#/settings', 'sliders', t('Settings'), 'Language, security, sync, log out', 'blue')}${it('#/credits', 'image', 'Photo credits', 'Sources and licences of the photos', 'green')}<button class="li" data-act="lock"><span class="li-ic tone-orange">${icon('lock', 20)}</span><span class="li-main"><b>${t('Lock app')}</b><span>Return to the PIN screen</span></span></button></div></div>`,
    };
  }
  const PHOTO_CREDITS = [
    ['Opening screen', 'L Vismaya - bungalow-02.jpg', 'ArchKarl', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0'],
    ['Cement', 'Portland Cement Bags.jpg', 'KVDP', 'Public domain', ''],
    ['Metal 20 mm', '20mm-aggregate.jpg', 'Billbeee at English Wikipedia', 'CC BY 3.0', 'https://creativecommons.org/licenses/by/3.0'],
    ['Metal 40 mm', 'Crushed stones gravel.jpg', 'Microrao', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0'],
    ['Steel', '20 mm TMT bars manufactured at Durgapur Steel Factory - 1.jpg', 'SAIL, Durgapur Steel Plant', 'GODL-India', 'https://www.data.gov.in/Godl'],
    ['Bricks', 'Red bricks.jpg', 'Ramesh NG', 'CC BY-SA 2.0', 'https://creativecommons.org/licenses/by-sa/2.0'],
    ['Blocks', 'Concrete masonry units.jpg', 'USACE Afghanistan Engineer District-South', 'CC BY-SA 2.0', 'https://creativecommons.org/licenses/by-sa/2.0'],
    ['Tiles', 'Stack of floor tiles for Mudanyuan Station, Exit G (20211112151834).jpg', 'N509FZ', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0'],
    ['Wood', 'Timber sawmill storage with sawn wood beams Khulna.jpg', 'TanvirSdq', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0'],
  ];
  function vCredits() {
    const row = ([use, file, by, lic, url]) => `<div class="li static"><span class="li-main"><b>${esc(use)}</b><span><a href="https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replace(/ /g, '_'))}" target="_blank" rel="noopener">${esc(file)}</a></span><span class="li-meta">By ${esc(by)} · ${url ? `<a href="${url}" target="_blank" rel="noopener">${esc(lic)}</a>` : esc(lic)}</span></span></div>`;
    return { nav: 'more', html: `${topbar('Photo credits')}<div class="body"><p class="muted small">The house photo on the opening and login screens and the material photos are from Wikimedia Commons, used under the licences shown. They were resized and cropped.</p><div class="card list">${PHOTO_CREDITS.map(row).join('')}</div></div>` };
  }
  const NOTE_GROUPS = [['now', 'Needs attention'], ['due', 'Payments due'], ['info', 'Updates']];
  function noteItem(n) {
    const sub = [t(n.kind), n.body()].filter(Boolean).join(' · ');
    return `<div class="nt nt-${n.tone}"><button class="nt-main" data-go="${n.go}"><span class="li-ic tone-${n.tone}">${icon(n.icon, 14)}</span>
        <span class="nt-l"><b>${esc(t(n.who))}</b><span title="${esc(sub)}"><em>${esc(t(n.kind))}</em>${n.body() ? ` · ${esc(n.body())}` : ''}</span></span>
        ${n.val ? `<b class="nt-v${n.good ? ' in' : ''}">${n.val}</b>` : ''}${n.btn ? '' : icon('chevron', 12)}</button>
      ${n.btn ? `<button class="nt-btn" data-go="${n.btn[1]}" aria-label="${t(n.btn[0])} – ${esc(t(n.who))}"><span>${t(n.btn[2])}</span></button>` : ''}
      ${n.bar ? `<i class="nt-bar" style="--w:${n.bar}%" aria-hidden="true"></i>` : ''}</div>`;
  }
  const noNotes = () => empty(t('All clear. Nothing needs your attention.'), 'bell');
  function vNotifications() {
    const all = notifications();
    const groups = NOTE_GROUPS.map(([g, l]) => [g, l, all.filter((n) => n.g === g)]).filter(([, , x]) => x.length);
    return { nav: 'more', html: `${topbar(t('Notifications'))}<div class="body">${groups.map(([g, l, x]) => `<details class="card list nt-card" open><summary class="nt-h ${g}"><b>${t(l)}</b><span>${x.length}</span>${icon('chevron', 12)}</summary>${x.map(noteItem).join('')}</details>`).join('') || `<div class="card">${noNotes()}</div>`}</div>` };
  }
  // The bell on Home opens a panel with the first alerts. The bell, a tap outside or Esc closes it.
  const BELL_MAX = 4;
  function openBell() {
    closeSheet(); closeBell(); const all = notifications(); const bell = app.querySelector('.bell'); const hdr = app.querySelector('.hdr'); if (!bell || !hdr) return;
    const el = document.createElement('div'); el.id = 'np'; el.className = 'np';
    const box = app.getBoundingClientRect(); el.style.top = `${hdr.getBoundingClientRect().bottom - box.top - app.clientTop}px`;
    el.innerHTML = `<div class="np-bg" data-act="bell-close"></div><section class="np-box" role="dialog" aria-label="${t('Notifications')}" tabindex="-1">
      <div class="np-h"><b>${t('Notifications')}</b>${all.length ? `<span>${all.length}</span>` : ''}<button data-act="bell-close" aria-label="${t('Close')}">${icon('x', 15)}</button></div>
      <div class="np-list">${all.slice(0, BELL_MAX).map(noteItem).join('') || noNotes()}</div>
      ${all.length ? `<button class="np-more" data-go="#/notifications">${t('View more')}${all.length > BELL_MAX ? ` (${all.length - BELL_MAX})` : ''} ${icon('chevron', 12)}</button>` : ''}</section>`;
    app.appendChild(el); bell.setAttribute('aria-expanded', 'true'); requestAnimationFrame(() => el.classList.add('in')); el.querySelector('.np-box').focus({ preventScroll: true });
  }
  function closeBell(back) {
    const el = document.getElementById('np'); if (!el) return; el.remove();
    const bell = app.querySelector('.bell'); if (bell) { bell.setAttribute('aria-expanded', 'false'); if (back) bell.focus({ preventScroll: true }); }
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.getElementById('np')) closeBell(true); });
  function vActivity() {
    const log = ui.actTab === 'changes';
    const all = log ? [] : activity(null, Infinity); let n = Math.min(ui.actLimit, all.length); while (n < all.length && all[n].date === all[n - 1].date) n++; // whole days, so the day totals are right
    return { nav: 'more', html: `${topbar(t('Recent Activity'))}<div class="body">${chips('act-tab', [['entries', t('Entries')], ['changes', t('Edited and deleted')]], ui.actTab)}${log ? changeLog() : `${actDays(all.slice(0, n)).map((g) => `<div class="card list act-card">${actHead(g, true)}${g.items.map(actItem).join('')}</div>`).join('') || `<div class="card">${empty(t('Your entries will be listed here.'), 'clock')}</div>`}
      ${n < all.length ? `<button class="btn ghost block" data-act="act-more">${t('Show more')}</button>` : ''}`}</div>` };
  }
  // ---------- edited and deleted entries: the earlier values, and bringing back what was deleted ----------
  const LOG_AS = {
    bill: ['Bill photo', (v) => (v ? t('Attached') : '')], pic: ['Photo', (v) => (v ? t('Attached') : '')], doc: ['Document type', (v) => docKind(v)],
    amount: ['Amount', inr], budget: ['Budget', inr], wage: ['Daily Wage', inr], date: ['Date', dFmt], start: ['Start date', dFmt], expectedEnd: ['Expected end date', dFmt], actualEnd: ['Completed on', dFmt],
    pid: ['Site', (v) => (proj(v) || {}).name], cat: ['Category', (v) => catName(v)], sid: ['Supplier', (v) => supplier(v).name], wid: ['Worker', (v) => worker(v).name], person: ['Person', (v) => person(v).name], paidBy: ['Paid by', (v) => person(v).name], client: ['Client', (v) => person(v).name],
    funding: ['Whose Fund', (v) => (v || []).map((f) => person(f.person).name).join(', ')], items: ['Material', (v) => { const i = v[0]; return [mat(i.mat).short, i.qty ? qtyFmt(i.qty, i.unit) : '', i.rate ? `× ${inr(i.rate)}` : ''].filter(Boolean).join(' '); }],
    mode: ['Payment mode', (v) => t(v)], ref: ['Reference'], desc: ['Description'], notes: ['Notes'], note: ['Notes'], invoice: ['Invoice no.'], vehicle: ['Vehicle no.'], paidTo: ['Paid to'], paidToInfo: ['Driver / provider details'], name: ['Name'], location: ['Site location'], area: ['Area (sq ft)'],
    status: ['Status', (v) => t(siteState({ status: v })[0])], progress: ['Work completed (%)', (v) => `${v}%`], phone: ['Phone number'], address: ['Address'], type: ['Type', (v) => t(v === 'revenue' ? 'Client Income' : 'Loan / own money')],
  };
  function changeLog() {
    const by = new Map(); for (const e of S.log) { if (!by.has(e.change)) by.set(e.change, []); by.get(e.change).push(e); }
    const list = [...by.values()].filter((g) => g.some((e) => !['attendance', 'assignments'].includes(e.tb))).sort((a, b) => b[0].at - a[0].at); if (!list.length) return `<div class="card">${empty(t('Nothing was edited or deleted yet.'), 'clock')}</div>`;
    const show = (k, v) => { const f = LOG_AS[k]; return v === null || v === undefined || v === '' ? '—' : esc((f[1] ? f[1](v) : v) || '—'); };
    const LOOK = { edit: ['edit', 'blue', 'Edited'], delete: ['trash', 'red', 'Deleted'], restore: ['refresh', 'green', 'Brought back'], unused: ['info', 'orange', 'Not used'] };
    return `<div class="card list log">${list.slice(0, ui.actLimit).map((g) => {
      const main = g.find((e) => e.action === 'unused') || g.find((e) => !['attendance', 'assignments', 'files'].includes(e.tb)) || g.find((e) => e.tb === 'files'); const [ic, tone, word] = LOOK[main.action];
      const lines = g.filter((e) => e.after && ['edit', 'unused'].includes(e.action) && !['attendance', 'assignments'].includes(e.tb)).flatMap((e) => Object.keys(e.after).filter((k) => LOG_AS[k] && !(k === 'desc' && e.before && e.after.items) && !(e.before && show(k, e.before[k]) === show(k, e.after[k]))).map((k) => `<span class="lg-l"><small>${t(LOG_AS[k][0])}</small>${e.before ? `<s>${show(k, e.before[k])}</s> → ` : ''}<b>${show(k, e.after[k])}</b></span>`));
      const gone = g.filter((e) => e.action === 'delete' && e.tb !== 'attendance'); const canBack = main.action === 'delete' && gone.every((e) => !(db[e.tb] || []).some((x) => x.id === e.rec)) && !S.queue.some((c) => c.ops.some((o) => o.op === 'back' && o.id === main.change));
      return `<div class="lg-r"><span class="li-ic tone-${tone}">${icon(ic, 15)}</span><span class="li-main"><b>${esc(main.label)}</b><span>${t(word)} · ${new Date(main.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}${main.by ? ` · ${esc(main.by.split(' ')[0])}` : ''}</span>
        ${main.action === 'unused' ? `<span class="warn">${t('A later change from another device was kept instead.')}</span>` : ''}${lines.join('')}</span>${canBack ? `<button class="mini-btn" data-act="bring-back" data-id="${esc(main.change)}">${t('Bring back')}</button>` : ''}</div>`; }).join('')}</div>
      ${list.length > ui.actLimit ? `<button class="btn ghost block" data-act="act-more">${t('Show more')}</button>` : ''}`;
  }
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; });
  function vSettings() {
    const lang = window.I18N.getLang();
    return {
      nav: 'more', html: `${topbar(t('Settings'))}<div class="body">
      <div class="card">${sectionHead(t('Language'))}<div class="seg">${[['en', 'English'], ['ml', 'മലയാളം']].map(([v, l]) => `<button class="${lang === v ? 'on' : ''}" data-act="lang" data-v="${v}" aria-pressed="${lang === v}">${l}</button>`).join('')}</div></div>
      <div class="card">${sectionHead(t('Offline & sync'))}
        <label class="switch-row"><span><b>${t('Work offline')}</b><small>${t('New entries stay on this device until you switch back.')}</small></span><input type="checkbox" class="switch" data-act="toggle-offline" ${prefs.offline ? 'checked' : ''}></label>
        <div class="sync-box">${icon(!isOnline() ? 'cloudOff' : waitingAll() ? 'cloud' : 'cloudCheck', 22)}<div><b>${S.syncing && S.queue.length ? t('Syncing') : waitingAll() ? `${waitingAll()} ${t('waiting')}` : t('All synced')}</b><small>${!isOnline() ? t('Offline') : S.meta.last ? `${t('Last synced')} ${new Date(S.meta.last).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}` : ''}</small></div>
          <button class="mini-btn" data-act="sync-now" ${isOnline() ? '' : 'disabled'}>${icon('refresh', 16)} ${t('Sync now')}</button></div>
        ${S.queue.length + S.unsent.length ? `<ul class="pend-list">${S.queue.slice(0, 30).map((c) => (c.err ? `<li class="bad">${icon('alert', 14)}<span><b>${esc(c.label)}</b>${esc(t(c.err))}</span><button class="mini-btn" data-act="drop" data-id="${c.id}">${t('Remove')}</button></li>` : `<li>${icon('cloudOff', 14)} ${esc(c.label)}</li>`)).join('')}${S.unsent.filter((h) => h.err).map((h) => `<li class="bad">${icon('alert', 14)}<span><b>${esc((getFile(h.id) || { name: t('Photo') }).name)}</b>${esc(t(h.err))}</span><button class="mini-btn" data-act="file-drop" data-id="${h.id}">${t('Remove')}</button></li>`).join('')}${S.unsent.some((h) => !h.err) ? `<li>${icon('image', 14)} ${t('Photos and documents waiting to upload')}: ${S.unsent.filter((h) => !h.err).length}</li>` : ''}</ul>` : ''}</div>
      <div class="card">${sectionHead(t('Security'))}
        ${[['change-pin', 'lock', 'Change PIN', 'blue']].map(([act, ic, l, tone]) => `<button class="li" data-act="${act}"><span class="li-ic tone-${tone}">${icon(ic, 20)}</span><span class="li-main"><b>${t(l)}</b></span>${icon('chevron', 18, 'muted')}</button>`).join('')}
        ${canBio ? `<label class="switch-row"><span><b>${t('Unlock with fingerprint')}</b></span><input type="checkbox" class="switch" data-act="toggle-bio" ${(A.account() || {}).bio ? 'checked' : ''}></label>` : ''}
        <button class="li" data-go="#/devices"><span class="li-ic tone-green">${icon('phone', 20)}</span><span class="li-main"><b>${t('Logged-in devices')}</b><span>${t('Log out a lost phone')}</span></span>${icon('chevron', 18, 'muted')}</button>
        <button class="li" data-act="logout"><span class="li-ic tone-orange">${icon('logout', 20)}</span><span class="li-main"><b>${t('Log out')}</b><span>${esc(normPhone((A.account() || {}).phone || '') || '')}</span></span></button></div>
      <div class="card">${sectionHead(t('Backup'))}
        <button class="li" data-go="#/backup"><span class="li-ic tone-green">${icon('cloudCheck', 20)}</span><span class="li-main"><b>${t('Backup and export')}</b><span>${S.meta.backup ? `${t('Last backup')} ${atTime(S.meta.backup)}` : t('Backups, Excel copy and check of totals')}</span></span>${icon('chevron', 18, 'muted')}</button></div>
      <div class="card">${sectionHead('App')}
        <button class="li" data-act="install"><span class="li-ic tone-green">${icon('install', 20)}</span><span class="li-main"><b>${t('Install app')}</b><span>${installEvt ? 'Add ConstructFlow to your home screen' : 'Use your browser menu → Install app / Add to Home screen'}</span></span></button>
        </div>
      <div class="card">${kv([['Owner', esc((A.account() || {}).name || '')], ['Sites', db.projects.length], ['Workers', db.workers.length], ['Material receipts', db.materialReceipts.length], ['Payments', db.payments.length]])}</div></div>`,
    };
  }
  // ---------- backup and export ----------
  let backups = null; let totalsBox = '';
  function backupList() {
    if (!backups) return `<p class="muted small">${t('Loading…')}</p>`;
    if (backups.error) return `<p class="note bad">${icon('alert', 14)} ${esc(t(backups.error))}</p>`;
    const l = backups.list; if (!l.length) return empty(t('No backup yet. The first one is made on its own within a day.'), 'cloud');
    return `<div class="list">${l.slice(0, 7).map((b) => `<div class="li"><span class="li-ic tone-green">${icon('cloudCheck', 20)}</span><span class="li-main"><b>${atTime(b.at)}</b><span>${b.records} ${t('records')} · ${b.files} ${t('photos and documents')}</span>${b.filesLeft ? `<span class="warn">${t('Photos still to be copied')}: ${b.filesLeft}</span>` : ''}${b.filesLost ? `<span class="warn">${t('Photos missing on the server')}: ${b.filesLost}</span>` : ''}</span><button class="mini-btn" data-act="bk-get" data-name="${esc(b.name)}" aria-label="${t('Download')} ${atTime(b.at)}">${icon('download', 16)}</button></div>`).join('')}</div>`;
  }
  const showBackups = () => { const el = document.getElementById('bk'); if (el) el.innerHTML = backupList(); };
  const loadBackups = () => A.api('backup').then((r) => { backups = r.ok ? { list: r.backups } : { error: r.error }; showBackups(); });
  function vBackup() {
    loadBackups();
    return { nav: 'more', html: `${topbar(t('Backup and export'))}<div class="body bkp">
      <div class="card">${sectionHead(t('Daily backup'))}<p class="muted small">${t('A copy of all records, photos and documents is made on the server every night and checked.')}</p>
        <div id="bk">${backupList()}</div><button class="btn primary block" data-act="bk-now" ${isOnline() ? '' : 'disabled'}>${icon('cloudCheck', 18)} ${t('Back up now')}</button>
        <p class="muted small">${t('The download holds all records, but no photos. It contains phone numbers and amounts, so keep it in a safe place.')}</p></div>
      <div class="card">${sectionHead(t('Your own copy in Excel'))}<p class="muted small">${t('One file with every site, payment, material, wage and total. It also works offline.')}</p><button class="btn green block" data-act="export-all">${icon('sheet', 18)} ${t('Export to Excel')}</button></div>
      <div class="card">${sectionHead(t('Check the totals'))}<p class="muted small">${t('Compares the figures in the reports with totals that the server adds up on its own.')}</p><div id="chk" aria-live="polite">${totalsBox}</div><button class="btn ghost block" data-act="check-totals" ${isOnline() ? '' : 'disabled'}>${icon('refresh', 18)} ${t('Check now')}</button></div></div>` };
  }
  const FIGS = { revenue: 'Client Income', investment: 'Partner loans', cost: 'Cost to date', paid: 'Cash paid out', available: 'Available', supDue: 'Supplier outstanding', wageDue: 'Wages due', advBal: 'Advances to recover', profit: 'Profit' };
  const siteFigs = (id) => ({ ...projectStats(id), profit: pnl(id).profit });
  async function checkTotals() {
    const say = (html) => { totalsBox = html; const el = document.getElementById('chk'); if (el) el.innerHTML = html; };
    const bad = (msg) => say(`<p class="note bad">${icon('alert', 14)} ${esc(t(msg))}</p>`);
    say(`<p class="muted small">${t('Checking…')}</p>`);
    for (let i = 0; i < 3; i++) {
      await S.sync(api, {}); if (S.queue.length) return bad('Some entries are not on the server yet. Sync first, then check again.');
      const r = await A.api('totals'); if (!r.ok) return bad(r.error);
      if (r.rev !== S.meta.rev || r.book !== S.meta.book) continue; // the other device has just added something
      const diff = []; const ids = new Set(r.sites.map((x) => x.id));
      for (const p of db.projects) if (!ids.has(p.id)) diff.push([p.name, t('Site'), '—', '—']);
      for (const x of r.sites) {
        const p = proj(x.id); if (!p) { diff.push([x.id, t('Site'), '—', '—']); continue; } const mine = siteFigs(x.id);
        for (const [k, l] of Object.entries(FIGS)) if (Math.abs(mine[k] - x[k]) >= 0.005) diff.push([p.name, t(l), inr(mine[k]), inr(x[k])]);
        for (const c of new Set([...Object.keys(mine.costs), ...Object.keys(x.costs)])) if (c !== 'total' && Math.abs((mine.costs[c] || 0) - (x.costs[c] || 0)) >= 0.005) diff.push([p.name, catName(c), inr(mine.costs[c] || 0), inr(x.costs[c] || 0)]);
      }
      if (!diff.length) return say(`<p class="note ok">${icon('check', 14)} ${t('All totals are the same as on the server.')} <span>${t('Sites')}: ${r.sites.length} · ${atTime(Date.now())}</span></p>`);
      return say(`<p class="note bad">${icon('alert', 14)} ${t('These totals are different from the server:')}</p><table class="tbl"><thead><tr><th>${t('Site')}</th><th></th><th class="r">${t('This device')}</th><th class="r">${t('Server')}</th></tr></thead><tbody>${diff.map((d) => `<tr>${d.map((v, n) => `<td class="${n > 1 ? 'r' : ''}">${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
    }
    return bad('Entries are being added on another device. Please check again in a minute.');
  }
  // every record in one workbook, with names instead of internal numbers
  function exportAll() {
    const site = (id) => (proj(id) || {}).name || ''; const sup = (id) => (id && id !== NO_SUP.id ? supplier(id).name : ''); const wk = (id) => (id ? worker(id).name : ''); const who = (id) => (id ? person(id).name : ''); const yes = (v) => (v ? 'Yes' : '');
    const R = { title: 'ConstructFlow records', sub: `Prepared ${dFmt(TODAY)} · ConstructFlow${waitingAll() ? ` · ${waitingAll()} entries not on the server yet are included` : ''}`, summary: [['Sites', db.projects.length], ['Payments', db.payments.length], ['Material receipts', db.materialReceipts.length], ['Funds received', db.receipts.length], ['Workers', db.workers.length], ['Suppliers', db.suppliers.filter((x) => x.id !== NO_SUP.id).length]], sections: [] };
    const add = (name, cols, rows) => R.sections.push({ name, cols, rows });
    add('Totals by site', ['Site', 'Budget', ...Object.values(FIGS)], db.projects.map((p) => { const f = siteFigs(p.id); return [p.name, p.budget, ...Object.keys(FIGS).map((k) => f[k])]; }));
    add('Sites', ['Site', 'Location', 'Client', 'Status', 'Completed %', 'Start', 'Expected end', 'Completed on', 'Area (sq ft)', 'Budget', 'Description'], db.projects.map((p) => [p.name, p.location, who(p.client), siteState(p)[0], siteProgress(p), dFmt(p.start), dFmt(p.expectedEnd), dFmt(p.actualEnd), p.area || '', p.budget, p.desc || '']));
    add('Budgets', ['Site', 'Category', 'Budget', 'Actual'], db.projects.flatMap((p) => LIST.categories.map((c) => [p.name, c.en, (db.projectBudgets[p.id] || {})[c.id] || 0, costs(p.id)[c.id] || 0])));
    add('Funds received', ['Date', 'Site', 'Person', 'Type', 'Amount', 'Mode', 'Reference', 'Note', 'Opening figure'], db.receipts.map((x) => [dFmt(x.date), site(x.pid), who(x.person), x.type === 'revenue' ? 'Client income' : 'Loan / own money', x.amount, x.mode, x.ref || '', x.note || '', yes(x.opening)]));
    add('Payments', ['Date', 'Site', 'Type', 'Category', 'Supplier', 'Worker', 'Description', 'Amount', 'Mode', 'Reference', 'Paid by', 'Whose fund', 'Paid to', 'Details', 'Vehicle', 'Notes', 'Opening figure'], db.payments.map((x) => [dFmt(x.date), site(x.pid), x.kind, cat(x.cat).en, sup(x.sid), x.wid ? wk(x.wid) : x.kind === 'wages' ? dayCrew(x).map((a) => wk(a.wid)).join(', ') : '', x.desc || '', x.amount, x.mode, x.ref || '', who(x.paidBy), (x.funding || []).map((f) => `${who(f.person)} ${f.amount}`).join('; '), x.paidTo || '', x.paidToInfo || '', x.vehicle || '', x.notes || '', yes(x.opening)]));
    add('Materials received', ['Date', 'Site', 'Supplier', 'Material', 'Quantity', 'Unit', 'Rate', 'Amount', 'Still to pay', 'Invoice', 'Vehicle', 'Note', 'Opening figure'], db.materialReceipts.map((m) => { const i = m.items[0]; return [dFmt(m.date), site(m.pid), sup(m.sid), i.mat ? mat(i.mat).name : '', i.qty || '', i.unit || '', i.rate || '', m.amount, receiptDue(m), m.invoice || '', m.vehicle || '', m.note || '', yes(m.opening)]; }));
    add('Attendance', ['Date', 'Site', 'Worker', 'Status', 'Wage', 'Part of daily total'], db.attendance.map((a) => [dFmt(a.date), site(a.pid), wk(a.wid), a.status, a.wage || 0, a.amt ?? '']));
    add('Advances recovered', ['Date', 'Site', 'Worker', 'Amount', 'Note'], db.adjustments.map((a) => [dFmt(a.date), site(a.pid), wk(a.wid), a.amount, a.desc || '']));
    add('Workers', ['Name', 'Trade', 'Daily wage', 'Phone', 'Home town', 'Joined', 'Days', 'Earned', 'Wages paid', 'Advance balance', 'Wages due'], db.workers.map((w) => { const l = workerLedger(w.id, null); return [w.name, w.trade, w.wage, w.phone || '', w.from || '', dFmt(w.joined), l.days, l.earned, l.salary, l.advBal, l.due]; }));
    add('Suppliers', ['Name', 'Contact', 'Phone', 'Address', 'GSTIN', 'Deals in', 'Purchases', 'Paid', 'Outstanding'], db.suppliers.map((x) => { const f = supplierStats(x.id, null); return [x.name, x.contact || '', x.phone || '', x.address || '', x.gstin || '', x.deals || '', f.purchases, f.paid, f.due]; }));
    add('People', ['Name', 'Role', 'Phone', 'Place', 'Address', 'Received', 'Used', 'Balance'], db.people.map((x) => { const f = personFunds(x.id, null); return [x.name, x.role, x.phone || '', x.place || '', x.address || '', f.received, f.used, f.balance]; }));
    add('Photos and documents', ['Date', 'Site', 'Kind', 'Name', 'Size (KB)'], db.files.map((f) => [dFmt(f.date), site(f.pid), f.kind, f.name, Math.ceil(f.size / 1024)]));
    exportXlsx(R, `ConstructFlow_records_${TODAY}`);
  }

  const vNotFound = () => ({ nav: 'home', html: `${topbar('Not found')}<div class="body">${empty('This item does not exist.')}<button class="btn primary block" data-go="#/home">Go home</button></div>` });

  // ================= forms =================
  let fstate = {};
  // a form left to add a supplier is kept here and restored, with the new supplier selected, on return
  const drafts = new Map(); let returnHash = ''; let pendingPick = null;
  function saveDraft(f) {
    let fs; try { fs = structuredClone(fstate); } catch (e) { fs = JSON.parse(JSON.stringify(fstate)); }
    const values = [...f.elements].filter((e) => e.name && !e.dataset.fund).map((e) => [e.name, e.type === 'checkbox' ? e.checked : e.value]);
    const sc = app.querySelector('.scroll'); returnHash = location.hash;
    drafts.set(returnHash, { form: f.dataset.form, fstate: fs, values, top: sc ? sc.scrollTop : 0 });
  }
  // the small picture first, then the real one as soon as it is here
  const urls = new Map(); const freeUrls = () => { for (const u of urls.values()) URL.revokeObjectURL(u); urls.clear(); };
  async function fileUrl(id) { if (!urls.has(id)) { const b = await S.file(id, raw); if (!urls.has(id)) urls.set(id, URL.createObjectURL(b)); } return urls.get(id); }
  function showShot(img, v) { const id = fileId(v); img.src = picture(v) || NO_PIC; if (id) { img.dataset.file = id; fillPictures(img.parentElement); } else delete img.dataset.file; }
  function fillPictures(root) { root.querySelectorAll('img[data-file]').forEach((img) => { const { file } = img.dataset; fileUrl(file).then((u) => { if (img.dataset.file === file) img.src = u; }, () => {}); }); }
  function restoreDraft(f, key) {
    const d = drafts.get(key); if (!d || d.form !== f.dataset.form) return false;
    drafts.delete(key); fstate = d.fstate; if (fstate.funding) refreshFunding();
    for (const [n, v] of d.values) { const el = f.elements[n]; if (!el || !el.tagName) continue; if (el.type === 'checkbox') el.checked = v; else el.value = v; }
    if (f.attachment && f.attachment.value) { const pv = f.querySelector('.att-prev'); if (pv) { showShot(pv, f.attachment.value); pv.hidden = false; } }
    if (pendingPick && pendingPick.hash === key && f.elements[pendingPick.field]) {
      f.elements[pendingPick.field].value = pendingPick.value;
      const due = f.querySelector('[data-out="due"]'); if (due && f.sid && f.pid) due.innerHTML = `${t('Outstanding')}: <b>${inr(Math.max(0, supplierStats(f.sid.value, f.pid.value).due))}</b>`;
      const sl = f.elements[pendingPick.field]; sl.classList.add('flash'); setTimeout(() => sl.classList.remove('flash'), 1600);
    }
    pendingPick = null;
    if (FORM_UPDATE[f.dataset.form]) FORM_UPDATE[f.dataset.form](f);
    const sc = app.querySelector('.scroll'); if (sc) sc.scrollTop = d.top;
    return true;
  }
  const today = () => TODAY;
  // people who can fund a payment on this site: those who have put money in first, then the other partners
  // the entry being edited: null for a new one
  function editing(tb) { if (!fstate.edit) return null; const x = db[tb].find((y) => y.id === fstate.edit); if (!x) throw Object.assign(new Error('This entry was deleted on another device.'), { field: '_' }); return x; }
  const keepRec = (tb, old, id, rec) => { if (old) { editRec(tb, old.id, rec); return { ...old, ...rec }; } return addRec(tb, { id: newId(id), ...rec }); };
  const fundPeople = (pid) => { const a = projectPeople(pid); return a.concat(db.people.filter((x) => x.role !== 'Client' && !a.includes(x))); };
  function fundingHtml() {
    const st = fstate.funding; const pid = st.pid;
    const bal = (id) => Math.max(0, personFunds(id, pid, st.except).balance);
    const opts = fundPeople(pid).map((x) => [x.id, `${x.name} · ${inr(bal(x.id))} available`]);
    return `<div class="field">${sel('fund_person', opts, st.person, `data-fund="person" aria-label="${t('Whose Fund')}"`)}<span class="hint">The person whose money pays for this</span></div>
      <div class="alloc-prev" data-fundprev>${allocPreview(allocation())}</div>
      ${field(t('Paid by'), sel('fund_paidby', db.people.filter((x) => x.role !== 'Client').map((x) => [x.id, x.name]), st.paidBy, 'data-fund="paidby"'), 'Who handed over the money. It can be someone other than whose fund was used.')}`;
  }
  function allocation() {
    const st = fstate.funding; const amount = Math.round(+st.amount || 0);
    const rows = st.person && amount ? [{ person: st.person, amount }] : [];
    const avail = st.person ? Math.max(0, personFunds(st.person, st.pid, st.except).balance) : 0;
    return { rows, avail, shortfall: fundShortfall(amount, avail), error: amount && !st.person ? 'Choose whose fund was used.' : '' };
  }
  const allocPreview = (a) => {
    const st = fstate.funding; if (a.error) return `<p class="err">${icon('alert', 14)} ${esc(a.error)}</p>`;
    if (!a.rows.length) return '';
    const n = esc(person(st.person).name);
    return a.shortfall ? `<p class="note">${icon('info', 14)} ${n} has ${inr(a.avail)} available on this site. The other <b>${inr(a.shortfall)}</b> is recorded as a loan from ${n} (own money).</p>`
      : `<p class="note ok">${icon('check', 14)} Paid from ${n}'s fund. ${inr(a.avail - a.rows[0].amount)} left after this.</p>`;
  };
  function initFunding(pid, amount, existing, except = fstate.editPay) {
    const people = projectPeople(pid);
    const best = people.slice().sort((a, b) => personFunds(b.id, pid, except).balance - personFunds(a.id, pid, except).balance)[0];
    fstate.funding = { pid, amount, except, person: best ? best.id : ownerId(), paidBy: ownerId() };
    if (existing && existing.length) fstate.funding.person = existing.slice().sort((a, b) => b.amount - a.amount)[0].person;
  }
  function refreshFunding(full = true) {
    const wrap = document.querySelector('[data-funding]'); if (!wrap) return;
    if (full) wrap.innerHTML = fundingHtml(); else { const pv = wrap.querySelector('[data-fundprev]'); if (pv) pv.innerHTML = allocPreview(allocation()); }
  }
  function saveFunding(pay) {
    const st = fstate.funding; const a = allocation(); const had = db.receipts.find((x) => x.payId === pay.id);
    const loan = { pid: pay.pid, person: st.person, date: pay.date, amount: a.shortfall, type: 'investment', mode: 'Cash', ref: 'Own money', note: 'Own money – covered a payment', payId: pay.id };
    if (a.shortfall) { if (had) editRec('receipts', had.id, loan); else addRec('receipts', { id: `OM${pay.id}`, ...loan }); } else if (had) delRec('receipts', had.id);
    pay.funding = a.rows; pay.paidBy = st.paidBy;
  }

  const PHONE_ERR = 'Enter a valid phone number, e.g. 94471 23456 (mobile) or 0474 2765432 (landline).';
  const selAdd = (label, name, opts, val, act, addLabel, hint = '', attrs = '') => `<div class="field"><span class="lbl">${label}</span><div class="sel-add">${sel(name, opts, val, attrs)}<button type="button" class="add-btn" data-act="${act}" aria-label="${addLabel}" title="${addLabel}">${icon('plus', 22)}</button></div>${hint ? `<span class="hint">${hint}</span>` : ''}</div>`;
  const supplierField = (val) => selAdd(t('Supplier'), 'sid', db.suppliers.map((x) => [x.id, x.name]), val, 'supplier-add', t('Add Supplier'));
  const MODES = [['Cash', 'Cash'], ['UPI', 'UPI'], ['Bank Transfer', 'Bank transfer (NEFT/IMPS)'], ['Cheque', 'Cheque']];
  const formShell = (title, name, inner, submit = t('Save')) => ({
    nav: false, html: `${topbar(title)}<div class="body"><form class="form" data-form="${name}" novalidate>${inner}
    <div class="form-err" role="alert"></div><div class="form-actions"><button type="button" class="btn ghost" data-act="back">${t('Cancel')}</button><button type="submit" class="btn primary">${submit}</button></div></form></div>`,
  });
  const attachField = (label = t('Attach bill')) => `<div class="field"><span class="lbl">${label}</span><div class="up-btns">
      <label class="up-btn">${icon('camera', 20)}<span><b>${t('Take photo')}</b></span><input type="file" accept="image/*" capture="environment" data-attach></label>
      <label class="up-btn">${icon('image', 20)}<span><b>${t('Upload photo')}</b></span><input type="file" accept="image/*" data-attach></label></div><input type="hidden" name="attachment"><img class="att-prev" alt="Attached bill preview" hidden></div>`;
  const fundingSection = () => `<fieldset class="fs"><legend>${t('Whose Fund')}</legend><div data-funding>${fundingHtml()}</div></fieldset>`;

  // sites to pick from in an entry form: the on going ones, plus the site the form was opened from
  const entrySites = (pid) => { const o = siteOptions(false, true); if (pid && proj(pid) && !o.some(([v]) => v === pid)) o.push([pid, proj(pid).name]); return o; };
  const matOptions = (grp) => [['', `${t('Select a material')}…`]].concat(LIST.materials.filter((m) => !grp || m.group === grp).map((m) => [m.id, `${m.name} (${m.unit})`]));
  function fMaterial(q) {
    const pid = proj(q.site) ? q.site : firstPid();
    fstate = { kind: 'material' }; initFunding(pid, 0);
    return formShell(t('Add Material'), 'material', `
      ${field(t('Site'), sel('pid', entrySites(pid), pid, 'required'))}
      <div class="two mat-two">${field(t('Category'), sel('mgrp', [['', t('All')]].concat(MAT_GROUPS.map((g) => [g, t(g)])), ''))}${selAdd(t('Material') + ' *', 'mat', matOptions(''), '', 'mat-add', t('Add new material'))}</div>
      <div class="two">${field(t('Quantity') + ' <span data-out="unit"></span>', inp('qty', 'number', '', 'min="0" step="any" inputmode="decimal"'))}${field(t('Rate') + ' (₹)', inp('rate', 'number', '', 'min="0" step="any" inputmode="decimal"'))}</div>
      <div class="two">${field(t('Total amount') + ' (₹) *', inp('amount', 'number', '', 'min="1" step="any" inputmode="decimal"'))}${field(t('Date'), inp('date', 'date', today(), `max="${TODAY}"`))}</div>
      <p class="hint amt-hint" data-out="amthint"></p>
      ${selAdd(t('Supplier'), 'sid', [[NO_SUP.id, t('Not specified')]].concat(db.suppliers.filter((x) => x.id !== NO_SUP.id).map((x) => [x.id, x.name])), NO_SUP.id, 'supplier-add', t('Add Supplier'))}
      <div class="two">${field(t('Invoice no.'), inp('invoice', 'text', '', `autocomplete="off"`))}${field(t('Vehicle no.'), inp('vehicle', 'text', '', `autocomplete="off"`))}</div>
      ${attachField(t('Invoice / bill photo'))}
      <div class="field"><span class="lbl">${t('Payment status')}</span><div class="seg" data-radio="paid"><button type="button" class="on" data-act="radio" data-v="no">${t('Unpaid')}</button><button type="button" data-act="radio" data-v="yes">${t('Paid')}</button></div><input type="hidden" name="paid" value="no"></div>
      <div data-paidnow hidden>${field(t('Payment mode'), sel('mode', MODES, 'Cash'))}${fundingSection()}</div>`);
  }
  const MAT_UNITS = ['Nos', 'Bags', 'cft', 'kg', 'Tonne', 'sqft', 'sqm', 'Metre', 'Feet', 'Litre', 'Load', 'Box', 'Set'];
  function fExpense(q) {
    const pid = proj(q.site) ? q.site : firstPid();
    fstate = { kind: 'expense' };
    const others = LIST.categories.filter((ct) => !['transport', 'materials', 'labour'].includes(ct.id));
    const cats = [['transport', catName('transport')]].concat(others.map((ct) => [ct.id, catName(ct.id)]), [['materials', 'Materials (cash purchase)'], ['labour', 'Labour (contract work)']]);
    return formShell(q.cat === 'transport' ? t('Add Equipment') : t('Add Expense'), 'expense', `
      ${field(t('Site') + ' *', sel('pid', entrySites(pid), pid))}
      ${selAdd(t('Expense category') + ' *', 'cat', cats, q.cat || 'transport', 'cat-add', t('Add new category'))}
      <div data-tr>${field(t('Equipment / vehicle') + ' *', `<input name="vehicle" type="text" autocomplete="off" maxlength="80">`, 'Type the equipment or vehicle used')}</div>
      <div data-ntr hidden>${field(t('Description') + ' *', inp('desc', 'text', '', ''))}</div>
      <div class="two">${field(t('Date') + ' *', inp('date', 'date', today(), `max="${TODAY}"`))}${field(t('Amount') + ' (₹) *', inp('amount', 'number', '', 'min="1" step="1" inputmode="numeric" required'))}</div>
      ${field(`${t('Paid to / person name')}<span data-trreq> *</span>`, `<input name="paidTo" type="text" autocomplete="off" maxlength="80">`, '<span data-out="payhint">Who received the money or did the work</span>', 'key-field')}
      <div data-tr>${field(t('Driver / provider details'), inp('paidToInfo', 'text', '', 'autocomplete="off"'))}</div>
      ${field(t('Additional details'), '<textarea name="notes" rows="2" maxlength="500"></textarea>')}
      ${field(t('Payment mode'), sel('mode', MODES, 'Cash'))}
      <p class="note" data-out="pfund"></p>${attachField()}`);
  }
  const INCOME_HINT = 'Money received from the client. Counted as project income.';
  const LOAN_HINT = 'Your own money, or a loan from a partner or another person. Kept separate from client income.';
  // who can appear in "Received from": clients for income, everyone else (owner, partners, others) for loans
  const rcPeople = (type, pid) => {
    const cl = proj(pid) ? proj(pid).client : '';
    const list = type === 'revenue' ? db.people.filter((x) => x.role === 'Client').sort((a, b) => (b.id === cl) - (a.id === cl)) : db.people.filter((x) => x.role !== 'Client');
    return list.map((x) => [x.id, type === 'revenue' ? x.name : `${x.name} (${x.role})`]);
  };
  function fReceipt(q) {
    const pid = proj(q.site) ? q.site : firstPid(); const cl = proj(pid) ? proj(pid).client : '';
    const type = q.type === 'investment' ? 'investment' : 'revenue'; const loan = type === 'investment';
    fstate = { kind: 'receipt' };
    return formShell(t('Receive Funds'), 'receipt', `
      ${field(t('Site'), sel('pid', entrySites(pid), pid))}
      <div class="field"><span class="lbl">${t('Type')}</span><div class="seg" data-radio="type"><button type="button" class="${loan ? '' : 'on'}" data-act="radio" data-v="revenue">${t('Client Income')}</button><button type="button" class="${loan ? 'on' : ''}" data-act="radio" data-v="investment">${t('Loan / own money')}</button></div><input type="hidden" name="type" value="${type}"><span class="hint" data-out="typehint">${loan ? LOAN_HINT : INCOME_HINT}</span></div>
      ${field(`<span data-out="fromlbl">${loan ? t('Lent by') : t('Client')}</span>`, sel('person', rcPeople(type, pid), loan ? ownerId() : cl), `<a href="#/new/person">+ ${t('Add Person')}</a>`)}
      <div class="two">${field(t('Date'), inp('date', 'date', today(), `max="${TODAY}"`))}${field(t('Amount') + ' (₹)', inp('amount', 'number', '', 'min="1" step="1" inputmode="numeric" required'))}</div>
      <div class="two">${field(t('Payment mode'), sel('mode', MODES, 'Bank Transfer'))}${field('Reference / UTR', inp('ref', 'text', '', 'autocomplete="off"'))}</div>
      ${field(t('Notes'), `<textarea name="note" rows="3" maxlength="500"></textarea>`)}`);
  }
  function fSupplierPay(q) {
    if (!db.suppliers.length) return vNeed(t('Pay Supplier'), 'No suppliers yet.', '#/new/supplier', 'Add Supplier', 'truck');
    const sid = q.supplier || db.suppliers[0].id;
    const sites = db.projects.map((p) => ({ p, due: supplierStats(sid, p.id).due })).filter((x) => x.due > 0).sort((a, b) => b.due - a.due);
    const pid = q.site || (sites[0] ? sites[0].p.id : firstPid());
    const due = Math.max(0, supplierStats(sid, pid).due);
    fstate = { kind: 'supplier-payment' }; initFunding(pid, due);
    return formShell(t('Pay Supplier'), 'supplier-payment', `
      ${supplierField(sid)}
      ${field(t('Site'), sel('pid', siteOptions(false), pid), '', '')}
      <div class="due-box" data-out="due">${t('Outstanding')}: <b>${inr(due)}</b></div>
      <div class="two">${field(t('Date'), inp('date', 'date', today(), `max="${TODAY}"`))}${field(t('Amount') + ' (₹)', inp('amount', 'number', due || '', 'min="1" step="1" inputmode="numeric" required'))}</div>
      <div class="two">${field(t('Payment mode'), sel('mode', MODES, 'Bank Transfer'))}${field('Reference / Cheque no.', inp('ref', 'text', ''))}</div>
      ${fundingSection()}`);
  }
  function fWorkerPay(q) {
    if (!db.workers.length) return vNeed(t('Pay Worker'), 'No workers yet.', '#/new/worker', 'Add Worker', 'users');
    const wid = q.worker || db.workers[0].id; const kind = q.kind || 'salary';
    const pid = currentSite(wid) || firstPid(); const l = workerLedger(wid, pid);
    const amt = kind === 'salary' ? Math.max(0, l.due) : '';
    fstate = { kind: 'worker-payment' }; initFunding(pid, amt);
    return formShell(t('Pay Worker'), 'worker-payment', `
      ${field(t('Worker'), sel('wid', db.workers.filter((w) => currentSite(w.id)).map((w) => [w.id, `${w.name} – ${w.trade}`]), wid))}
      <div class="field"><span class="lbl">Type</span><div class="seg" data-radio="kind"><button type="button" class="${kind === 'salary' ? 'on' : ''}" data-act="radio" data-v="salary">${t('Wages')}</button><button type="button" class="${kind === 'advance' ? 'on' : ''}" data-act="radio" data-v="advance">${t('Advance')}</button></div><input type="hidden" name="kind" value="${kind}"></div>
      ${field(t('Site'), sel('pid', siteOptions(false, true), pid))}
      <div class="due-box" data-out="wl">${wlBox(wid, pid)}</div>
      <div class="two">${field(t('Date'), inp('date', 'date', today(), `max="${TODAY}"`))}${field(t('Amount') + ' (₹)', inp('amount', 'number', amt, 'min="1" step="1" inputmode="numeric" required'))}</div>
      <div data-recover ${kind === 'salary' && l.advBal > 0 ? '' : 'hidden'}>${field('Recover from advance (₹)', inp('recover', 'number', '', `min="0" max="${l.advBal}" step="1" inputmode="numeric"`), 'Deducted from wages due; not paid in cash')}</div>
      ${field(t('Payment mode'), sel('mode', MODES, 'Cash'))}
      ${field(t('Description'), inp('desc', 'text', kind === 'advance' ? '' : `Wages up to ${dFmt(TODAY)}`, ''))}
      ${fundingSection()}`);
  }
  const wlBox = (wid, pid) => { const l = workerLedger(wid, pid); return `${t('Earned')} <b>${inr(l.earned)}</b> · ${t('Paid')} <b>${inr(l.salary)}</b><br>${t('Advance balance')} <b>${inr(l.advBal)}</b> · ${t('Wages due')} <b>${inr(l.due)}</b>`; };
  const DOC_KINDS = [['contract', 'Signed contract'], ['plan', 'Drawing / plan'], ['permit', 'Permit / approval'], ['estimate', 'Estimate / quotation'], ['kyc', 'Client ID / KYC'], ['other', 'Other']];
  const docKind = (k) => t((DOC_KINDS.find((x) => x[0] === k) || DOC_KINDS[5])[1]);
  const docPickers = (where, pid = '') => `<div class="up-btns">
      <label class="up-btn">${icon('camera', 22)}<span><b>${t('Take photo')}</b><small>${t('Use the camera')}</small></span><input type="file" accept="image/*" capture="environment" data-docpick="${where}" data-pid="${pid}"></label>
      <label class="up-btn">${icon('image', 22)}<span><b>${t('Gallery / files')}</b><small>${t('Photos or PDF, several at once')}</small></span><input type="file" accept="image/*,application/pdf" multiple data-docpick="${where}" data-pid="${pid}"></label></div>`;
  function docDraftHtml() {
    const items = fstate.docs || [];
    if (!items.length) return `<p class="hint">${t('No documents added yet. Photograph each page of the signed agreement.')}</p>`;
    const ok = items.filter((d) => d.res); const orig = sum(ok, (d) => d.res.origSize); const now = sum(ok, (d) => d.res.size);
    return `<ul class="doc-draft">${items.map((d, i) => `<li class="${d.err ? 'err' : ''}">
        <span class="dd-th">${d.res && d.res.thumb ? `<img src="${d.res.thumb}" alt="">` : d.res ? icon('file', 26) : `<span class="spin-dot"></span>`}</span>
        <span class="dd-main"><input value="${esc(d.name)}" data-dname="${i}" aria-label="Document name" maxlength="80">
          ${sel('', DOC_KINDS.map(([v, l]) => [v, t(l)]), d.kind, `data-dkind="${i}" aria-label="Document type"`)}
          <small>${d.err ? esc(d.err) : d.res ? `${DOCS.kb(d.res.origSize)} → <b>${DOCS.kb(d.res.size)}</b>${d.res.w ? ` · ${d.res.w}×${d.res.h}px` : ' · PDF kept as is'}` : t('Compressing…')}</small></span>
        <button type="button" class="icon-btn" data-act="doc-draft-del" data-i="${i}" aria-label="Remove ${esc(d.name)}">${icon('x', 18)}</button></li>`).join('')}</ul>
      ${ok.length ? `<p class="hint good">${icon('check', 14)} ${ok.length} ${ok.length === 1 ? 'file' : 'files'} · ${DOCS.kb(now)}${orig > now ? ` (was ${DOCS.kb(orig)}, ${Math.round((1 - now / orig) * 100)}% smaller)` : ''}</p>` : ''}`;
  }
  const refreshDocDraft = () => { const el = document.querySelector('[data-docdraft]'); if (el) el.innerHTML = docDraftHtml(); };
  const catField = (ct, b) => field(catName(ct.id), inp('b_' + ct.id, 'number', b ? b[ct.id] || '' : '', 'min="0" inputmode="numeric"'));
  function fSite(q, id) {
    const p = id ? proj(id) : null; const b = id ? db.projectBudgets[id] : null; const cl = p ? person(p.client) : null;
    fstate = { kind: 'site', id, docs: [], client: cl ? cl.id : null };
    const clients = db.people.filter((x) => x.role === 'Client' || db.projects.some((pr) => pr.client === x.id));
    const saved = id ? siteFiles(id).length : 0;
    return formShell(id ? 'Edit site' : t('Add Site'), 'site', `
      <fieldset class="fs"><legend>${icon('sites', 16)} ${t('Project details')}</legend>
      ${field(t('Site / project name') + ' *', inp('name', 'text', p ? p.name : '', 'required maxlength="80" autocomplete="off"'))}
      ${field(t('Site location') + ' *', inp('location', 'text', p ? p.location : '', 'required autocomplete="off"'), 'Village / town and district')}
      ${field(t('Project description / other details'), `<textarea name="desc" rows="2" maxlength="1000">${esc(p ? p.desc || '' : '')}</textarea>`)}
      <div class="two">${field(t('Start date') + ' *', inp('start', 'date', p ? p.start : TODAY, 'required'))}${field(t('Area (sq ft)') + ' *', inp('area', 'number', p && p.area ? p.area : '', 'min="1" step="1" inputmode="numeric" required'))}</div>
      ${field(t('Total project budget') + ' (₹) *', inp('budget', 'number', p ? p.budget : '', 'min="1" step="1" inputmode="numeric" required'), '<span data-out="blakh">Estimated cost of the whole project</span>')}
      </fieldset>
      <fieldset class="fs"><legend>${icon('user', 16)} ${t('Client details')}</legend>
      ${selAdd(t('Client') + ' *', 'client', [['', t('Select a client…')]].concat(clients.map((x) => [x.id, x.name])), cl ? cl.id : '', 'client-add', t('Add new client'), '<span data-out="clhint">Choose a client, or tap + to add a new one</span>', 'required')}
      ${field(t('Client phone number') + ' *', inp('cphone', 'tel', cl ? cl.phone || '' : '', 'inputmode="tel" autocomplete="off" required'))}
      ${field(t('Client address'), `<textarea name="caddress" rows="2" maxlength="300">${esc(cl ? cl.address || cl.place || '' : '')}</textarea>`)}
      ${field(t('Additional client details'), `<textarea name="cnotes" rows="2" maxlength="500">${esc(cl ? cl.notes || '' : '')}</textarea>`)}
      </fieldset>
      <fieldset class="fs"><legend>${icon('file', 16)} ${t('Documents')}</legend>
      <p class="hint">${t('Signed contract pages, approved plans, permits. Photos are compressed on this phone before upload and stay sharp enough to read and print.')}</p>
      ${saved ? `<p class="hint">${saved} ${saved === 1 ? 'document is' : 'documents are'} already saved. <a href="#/site/${id}/docs">Open Documents</a> to view or remove them.</p>` : ''}
      ${docPickers('form')}
      <div data-docdraft>${docDraftHtml()}</div>
      </fieldset>
      <fieldset class="fs"><legend>${icon('calendar', 16)} ${t('Completion')}</legend>
      <div class="two">${field(t('Expected end date') + ' *', inp('expectedEnd', 'date', p ? p.expectedEnd : '', 'required'))}${field(t('Work completed (%)'), inp('progress', 'number', p ? siteProgress(p) : 0, 'min="0" max="100" step="1" inputmode="numeric"'))}</div>
      </fieldset>
      <details class="fs bud-fs"${id ? ' open' : ''}><summary>${t('Budget by category (optional)')}</summary><div class="sub-fs"><div class="cat-list" data-catlist>${LIST.categories.map((ct) => catField(ct, b)).join('')}</div><button type="button" class="add-cat" data-act="cat-add">${icon('plus', 18)} ${t('Add budget category')}</button><p class="hint" data-out="bsum"></p><button type="button" class="mini-btn" data-act="auto-split">Auto-split from budget</button><p class="hint">Categories left blank share the rest of the budget in typical Kerala house proportions.</p></div>
      </details>
      ${id ? `<fieldset class="fs"><legend>${t('Status')}</legend>${field(t('Status'), sel('status', [['active', t('On Going')], ['stopped', t('Stopped')], ['completed', t('Completed')]], p.status), 'Choose Stopped if work has halted: the site leaves the daily wages and Add Workers lists. Mark the site Completed when the work is handed over. Its final profit and loss is then shown.')}</fieldset>` : ''}`, id ? t('Save') : t('Create site'));
  }
  function fWorker(q = {}) {
    const fixed = proj(q.site); // opened from a site: the worker joins that site
    fstate = { kind: 'worker' };
    return formShell(t('Add Worker'), 'worker', `${field(t('Name') + ' *', inp('name', 'text', '', 'required autocomplete="off"'))}
      <div class="two">${field('Trade', sel('trade', ['Mason', 'Head Mason', 'Helper', 'Carpenter', 'Bar Bender', 'Painter', 'Tiles Worker', 'Plumber', 'Electrician'].map((x) => [x, x]), 'Helper'))}${field(t('Daily Wage') + ' (₹)', inp('wage', 'number', '900', 'min="1" inputmode="numeric" required'))}</div>
      <div class="two">${field('Phone', inp('phone', 'tel', '', 'inputmode="tel" pattern="[0-9 ]{10,12}"'))}${field('Home town', inp('from', 'text', ''))}</div>
      ${fixed ? `<div class="field"><span class="lbl">${t('Site')}</span><div class="fixed-site">${icon('sites', 16)}<b>${esc(fixed.name)}</b></div><input type="hidden" name="pid" value="${fixed.id}"></div>` : field('Assign to site', sel('pid', [['', t('Not on a site yet')]].concat(siteOptions(false, true)), (activeProjects()[0] || { id: '' }).id))}
      <div class="field"><span class="lbl">${t('Photo')}</span><label class="attach wp-attach"><img class="wp-prev" alt="" hidden>${icon('camera', 20)}<span>Take photo or choose file (optional)</span><input type="file" accept="image/*" capture="user" data-wphoto=""></label><input type="hidden" name="photo"></div>`);
  }
  function fSupplier(q = {}) {
    fstate = { kind: 'supplier' };
    const from = q.return && drafts.get(returnHash) ? { material: t('Add Material Receipt'), 'supplier-payment': t('Pay Supplier') }[drafts.get(returnHash).form] : '';
    return formShell(t('Add Supplier'), 'supplier', `${from ? `<p class="note">${icon('info', 14)} After saving you go back to <b>${esc(from)}</b> with this supplier selected. Nothing you entered there is lost.</p>` : ''}
      ${field('Business name *', inp('name', 'text', '', 'required autocomplete="off"'))}
      <div class="two">${field('Contact person', inp('contact', 'text', '', 'autocomplete="off"'))}${field('Phone *', inp('phone', 'tel', '', 'inputmode="tel" required autocomplete="off"'))}</div>
      ${field('Address *', inp('address', 'text', '', 'required'))}${field('GSTIN', inp('gstin', 'text', '', 'maxlength="15" style="text-transform:uppercase"'), 'Optional. 15 characters; Kerala GSTINs start with 32.')}
      ${field('Supplies', inp('deals', 'text', '', ''))}`, q.return ? 'Save & go back' : t('Save'));
  }
  function fPerson() {
    fstate = { kind: 'person' };
    return formShell(t('Add Person'), 'person', `${field('Name', inp('name', 'text', '', 'required'))}${field('Role', sel('role', [['Partner', 'Partner (lends money)'], ['Client', 'Client'], ['Other', 'Other']], 'Partner'))}
      <div class="two">${field('Phone', inp('phone', 'tel', '', 'inputmode="tel"'))}${field('Place', inp('place', 'text', ''))}</div>`);
  }
  // Wages: pick the site and the working date, tick who worked, and type one total for all of them
  function fWages(q) {
    const p = proj(q.site) || activeProjects()[0]; if (!p) return vNeed(t('Daily Wages'), 'No sites are On Going', '#/new/site', 'Add Site', 'sites');
    const last = p.status === 'completed' ? p.actualEnd : TODAY; const first = p.start > last ? last : p.start;
    const date = q.date && q.date >= first && q.date <= last ? q.date : last; const yday = addDays(TODAY, -1);
    const crew = wageCrew(p.id, date); const ex = dayEntry(p.id, date); const mine = ex ? dayCrew(ex) : [];
    const keep = ui.wgKeep && ui.wgKeep.pid === p.id && (!ex || ui.wgKeep.date === date) ? ui.wgKeep : null; ui.wgKeep = null; // ticks made before changing the date or adding a worker
    const on = keep ? keep.on : mine.map((a) => a.wid); const amt = keep ? keep.amt : Object.fromEntries(mine.map((a) => [a.wid, a.amt || '']));
    const each = keep ? keep.each : mine.some((a) => a.amt); const total = keep ? keep.total : ex ? ex.amount : '';
    const old = crew.filter((w) => oldWage(attOn(w.id, p.id, date))); const open = crew.filter((w) => !old.includes(w));
    fstate = { kind: 'wages', pid: p.id, date, dirty: !!keep, manual: keep ? keep.manual : !!ex };
    const day = (d, l) => (d >= first && d <= last ? `<button type="button" class="${d === date ? 'on' : ''}" data-act="wg-date" data-v="${d}">${l}</button>` : '');
    return formShell(t('Daily Wages'), 'wages', `
      ${field(t('Site'), sel('pid', entrySites(p.id), p.id, 'data-act-change="wages-reload"'))}
      <div class="field"><span class="lbl">${t('Working date')}</span><div class="wg-when"><div class="seg">${day(TODAY, t('Today'))}${day(yday, t('Yesterday'))}</div>
        <label class="wg-date${date === TODAY || date === yday ? '' : ' on'}">${icon('calendar', 16)}<b>${dFmt(date)}</b><input type="date" name="date" value="${date}" min="${first}" max="${last}" data-act-change="wages-reload" aria-label="${t('Working date')}"></label></div></div>
      ${ex ? `<p class="note">${icon('info', 14)} ${t('Wages are already entered for this date. Saving will update them.')}</p>` : ''}
      <div class="wg-h"><span class="lbl">${t('Who worked on this day?')}</span><span>${open.length > 1 ? `<button type="button" class="mini-btn" data-act="wg-every">${t('Select all')}</button>` : ''}${p.status === 'active' ? `<button type="button" class="mini-btn" data-act="add-workers" data-site="${p.id}">${icon('plus', 13)} ${t('Add Workers')}</button>` : ''}</span></div>
      <div class="card list wg-pick">${open.map((w) => { const else_ = db.attendance.find((a) => a.wid === w.id && a.date === date && a.pid !== p.id && (a.day || a.wage > 0));
        return `<label class="wg-r">${wface(w, 30)}<span class="wg-who"><b>${esc(w.name)}</b><small>${esc(w.trade)}${else_ ? ` · <em>${t('Also at')} ${esc(proj(else_.pid).name)}</em>` : ''}</small></span>
          <span class="wg-one"><i>₹</i><input type="number" name="a_${w.id}" value="${amt[w.id] || ''}" min="0" step="1" inputmode="numeric" aria-label="${t('Amount')} – ${esc(w.name)}"></span>
          <input type="checkbox" name="ww" value="${w.id}" ${on.includes(w.id) ? 'checked' : ''} aria-label="${esc(w.name)}"></label>`; }).join('') || (old.length ? '' : empty('No workers on this site yet. Tap Add Workers.', 'users'))}
        ${old.map((w) => `<div class="wg-r done">${wface(w, 30)}<span class="wg-who"><b>${esc(w.name)}</b><small>${t('Already recorded')}</small></span><b>${inr(attOn(w.id, p.id, date).wage)}</b></div>`).join('')}</div>
      ${open.length ? `<label class="wg-each"><input type="checkbox" name="each" ${each ? 'checked' : ''}> ${t('Enter an amount for each worker (optional)')}</label>
      ${field(t('Payment mode'), sel('mode', MODES, keep ? keep.mode : ex ? ex.mode : 'Cash'))}
      <div class="field"><span class="lbl">${t('GPay screenshot (optional)')}</span><input type="hidden" name="attachment" value="${(keep ? keep.shot : ex && ex.attachment) || ''}">
        <label class="up-btn" data-shot-add>${icon('image', 20)}<span><b>${t('Attach screenshot')}</b></span><input type="file" accept="image/*" data-attach aria-label="${t('Attach screenshot')}"></label>
        <div class="shot-row" data-shot hidden><button type="button" class="shot-view" data-act="shot-view" aria-label="${t('View screenshot')}"><img class="att-prev" alt="GPay screenshot"><b>${t('View screenshot')}</b></button>
          <button type="button" class="link wg-del" data-act="shot-del">${icon('trash', 14)} ${t('Remove')}</button></div></div>
      <div class="card wg-total"><div class="wg-tl"><b>${t('Total wages paid')} *</b><span data-out="wgcount"></span></div><label class="wg-amt"><span>₹</span><input type="number" name="total" value="${total}" min="1" step="1" inputmode="numeric" aria-label="${t('Total wages paid')}"></label></div>` : ''}
      ${ex ? `<button type="button" class="link wg-del" data-act="wages-del" data-id="${ex.id}">${icon('trash', 14)} ${t('Delete this entry')}</button>` : ''}`, t('Save Wages'));
  }
  // remember what is ticked and typed while the date changes or a worker is added
  function keepWages() {
    const f = app.querySelector('form[data-form="wages"]'); if (!f || !f.total || !fstate.dirty) { ui.wgKeep = null; return; }
    const boxes = [...f.querySelectorAll('[name="ww"]')];
    ui.wgKeep = { pid: fstate.pid, date: fstate.date, on: boxes.filter((b) => b.checked).map((b) => b.value), amt: Object.fromEntries(boxes.map((b) => [b.value, f['a_' + b.value].value])), each: f.each.checked, total: f.total.value, mode: f.mode.value, shot: f.attachment.value, manual: fstate.manual };
  }
  // Site → Add Workers (pop-up): pick workers from the pool (everyone not on this site today) and add them to this site
  function addWorkersSheet(pid) {
    const p = proj(pid); if (!p) return;
    const title = `${t('Add Workers')} – ${esc(p.name)}`;
    if (p.status === 'completed') return openSheet(`<p class="small muted">${t('This site is completed. Workers can only be added to active sites.')}</p>`, { title });
    if (p.status === 'stopped') return openSheet(`<p class="small muted">${t('This site is stopped. Set it to On Going in Edit site to add workers.')}</p>`, { title });
    const here = new Set(crewOn(p.id, TODAY).map((w) => w.id));
    const pool = db.workers.filter((w) => !here.has(w.id)).map((w) => ({ w, at: currentSite(w.id) }))
      .sort((a, b) => (!!a.at - !!b.at) || a.w.name.localeCompare(b.w.name));
    openSheet(`<form class="form" data-sheet="pool" novalidate><input type="hidden" name="pid" value="${p.id}">
      <p class="small muted pool-sub">${here.size} ${here.size === 1 ? t('worker') : t('workers')} ${t('already on this site')}. ${t('Tick the workers to add.')}</p>
      <button type="button" class="pool-new" data-go="#/new/worker?site=${p.id}">${icon('plus', 18)}<span><b>${t('New worker')}</b><small>${t('Not in the list? Add a new worker to this site')}</small></span>${icon('chevron', 14)}</button>
      ${pool.length ? `<label class="search pool-search">${icon('search', 18)}<input type="search" name="pq" aria-label="${t('Search by name or trade')}" autocomplete="off" enterkeyhint="search"></label>
      <div class="pool-list">${pool.map(({ w, at }) => `<label class="card pool-row" data-name="${esc((w.name + ' ' + w.trade).toLowerCase())}">${wface(w, 32)}
          <span class="wg-who"><b>${esc(w.name)}</b><small>${esc(w.trade)} · ${inr(w.wage)} / ${t('day')}</small>${at ? `<small class="pool-at">${t('Now at')} ${esc(proj(at).name)}</small>` : `<small class="pool-free">${t('Free')}</small>`}</span>
          <input type="checkbox" name="pw" value="${w.id}" data-moving="${at ? 1 : ''}" aria-label="${esc(w.name)}"></label>`).join('')}</div>
      <p class="small muted pool-none" hidden>${t('No worker matches the search.')}</p>`
      : `<p class="small muted">${t('Every worker is already on this site. Use New worker to add someone.')}</p>`}
      <div class="pool-foot"><div class="pool-sum"><b data-out="poolsel">${t('No workers selected')}</b><small data-out="poolmove"></small></div>
        <div class="form-err" role="alert"></div>
        <div class="form-actions"><button type="button" class="btn ghost" data-act="close-sheet">${t('Cancel')}</button><button type="submit" class="btn primary"${pool.length ? '' : ' disabled'}>${t('Add to site')}</button></div></div></form>`, { title, cls: 'sheet-form sheet-pool' });
  }
  function poolSummary() {
    const f = document.querySelector('form[data-sheet="pool"]'); if (!f || !f.pq) return;
    const v = f.pq.value.trim().toLowerCase(); let shown = 0;
    f.querySelectorAll('.pool-row').forEach((r) => { const hide = v && !r.dataset.name.includes(v) && !r.querySelector('input').checked; r.hidden = !!hide; if (!hide) shown++; r.classList.toggle('on', r.querySelector('input').checked); });
    f.querySelector('.pool-none').hidden = !!shown;
    const sel = [...f.querySelectorAll('[name="pw"]:checked')]; const mv = sel.filter((x) => x.dataset.moving).length;
    f.querySelector('[data-out="poolsel"]').textContent = sel.length ? `${sel.length} ${sel.length === 1 ? t('worker') : t('workers')} ${t('selected')}` : t('No workers selected');
    f.querySelector('[data-out="poolmove"]').textContent = mv ? `${mv} ${t('will move from another site')}` : '';
  }
  function wagesSummary(el) {
    const f = app.querySelector('form[data-form="wages"]'); if (!f || !f.total) return;
    if (el) fstate.dirty = true;
    const shot = f.attachment.value; f.querySelector('[data-shot]').hidden = !shot; f.querySelector('[data-shot-add]').hidden = !!shot; if (shot) showShot(f.querySelector('.att-prev'), shot);
    if (el && el.name === 'total') fstate.manual = el.value !== '';
    const each = f.each.checked; const boxes = [...f.querySelectorAll('[name="ww"]')]; const on = boxes.filter((b) => b.checked);
    f.querySelector('.wg-pick').classList.toggle('each', each); boxes.forEach((b) => b.closest('.wg-r').classList.toggle('on', b.checked));
    const add = each ? sum(on, (b) => Math.round(+f['a_' + b.value].value || 0)) : 0;
    if (el && add && !fstate.manual) f.total.value = add;
    f.querySelector('[data-out="wgcount"]').textContent = `${nWorkers(on.length)} ${t('selected')}${add ? ` · ${inr(add)} ${t('entered')}` : ''}`;
    const all = f.querySelector('[data-act="wg-every"]'); if (all) all.textContent = on.length === boxes.length ? t('Clear all') : t('Select all');
  }

  // form behaviour: live updates
  const FORM_UPDATE = {
    receipt(f, el) { if (el && el.name === 'pid') FORM_RADIO.receipt(f, f.type.value); },
    wages(f, el) { wagesSummary(el); },
    material(f, el) {
      if (el && el.name === 'mgrp') { const keep = f.mat.value; f.mat.innerHTML = matOptions(el.value).map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join(''); f.mat.value = [...f.mat.options].some((o) => o.value === keep) ? keep : ''; }
      const m = mat(f.mat.value);
      if (el && ['mat', 'mgrp', 'date'].includes(el.name) && f.dataset.rated !== `${f.mat.value}|${f.date.value}`) {
        if (m && el.name === 'mat') { f.sid.value = m.supplier || NO_SUP.id; if (!f.sid.value) f.sid.value = NO_SUP.id; f.mgrp.value = m.group; }
        f.rate.value = m ? LIST.rateOn(m.id, f.date.value || TODAY) || '' : ''; f.dataset.rated = `${f.mat.value}|${f.date.value}`;
      }
      f.querySelector('[data-out="unit"]').textContent = m ? `(${m.unit})` : '';
      const qty = +f.qty.value || 0; const rate = +f.rate.value || 0; const calc = materialAmount(qty, rate);
      if (el && el.name === 'amount') fstate.amtManual = f.amount.value !== '' && Math.round(+f.amount.value) !== calc;
      else if (!fstate.amtManual) f.amount.value = calc || '';
      const amt = Math.round(+f.amount.value || 0);
      f.querySelector('[data-out="amthint"]').innerHTML = fstate.amtManual && calc ? `${icon('edit', 13)} Changed by you. Quantity × rate is ${inr(calc)}. <button type="button" class="link" data-act="amt-auto">Use ${inr(calc)}</button>` : calc ? `${icon('check', 13)} ${num(qty)} × ${inr(rate)} = <b>${inr(calc)}</b>` : t('Quantity × rate, or type the total');
      const paid = f.paid.value === 'yes'; f.querySelectorAll('[data-radio="paid"] button').forEach((b) => b.classList.toggle('on', (b.dataset.v === 'yes') === paid));
      f.querySelector('[data-paidnow]').hidden = !paid;
      fstate.funding.amount = amt;
      if (el && el.name === 'pid') { initFunding(f.pid.value, amt); refreshFunding(); } else refreshFunding(false);
    },
    expense(f, el) {
      const tr = f.cat.value === 'transport';
      f.querySelectorAll('[data-tr]').forEach((x) => { x.hidden = !tr; }); f.querySelector('[data-ntr]').hidden = tr; f.querySelector('[data-trreq]').hidden = !tr;
      const h = f.querySelector('[data-out="payhint"]'); const lastBy = (k, v) => db.payments.slice().reverse().find((x) => x[k] && x[k].toLowerCase() === v.trim().toLowerCase() && x.paidTo);
      if (el && el.name === 'vehicle' && f.vehicle.value.trim() && !f.paidTo.value.trim()) { const l = lastBy('vehicle', f.vehicle.value); if (l) { f.paidTo.value = l.paidTo; f.paidToInfo.value = l.paidToInfo || ''; h.textContent = `Filled in from the last ${l.vehicle} hire (${dShort(l.date)}). Change it if someone else was paid.`; } }
      if (el && el.name === 'paidTo') { const l = f.paidTo.value.trim() && lastBy('paidTo', f.paidTo.value); if (l && !f.paidToInfo.value.trim()) f.paidToInfo.value = l.paidToInfo || ''; h.textContent = l ? `Paid before: last on ${dFmt(l.date)}` : 'Who received the money or did the work'; }
      const was = fstate.edit && db.payments.find((x) => x.id === fstate.edit && x.pid === f.pid.value); const st = { available: projectStats(f.pid.value).available + (was ? was.amount : 0) }; const amt = +f.amount.value || 0; const pf = f.querySelector('[data-out="pfund"]');
      if (pf) pf.innerHTML = `${icon('wallet', 14)} Paid from the common project fund: ${inr(st.available)} available${amt > st.available ? ` <b class="neg">(short by ${inr(amt - st.available)})</b>` : amt ? `, ${inr(st.available - amt)} after this` : ''}.`;
    },
    'supplier-payment'(f, el) {
      if (el && (el.name === 'sid' || el.name === 'pid')) {
        if (el.name === 'sid' && !fstate.edit) { const best = db.projects.map((p) => ({ p, due: supplierStats(f.sid.value, p.id).due })).sort((a, b) => b.due - a.due)[0]; if (best && best.due > 0) f.pid.value = best.p.id; }
        const due = dueNow(f.sid.value, f.pid.value);
        f.querySelector('[data-out="due"]').innerHTML = `${t(fstate.edit ? 'Outstanding without this payment' : 'Outstanding')}: <b>${inr(due)}</b>`; if (!fstate.edit) f.amount.value = due || '';
        initFunding(f.pid.value, +f.amount.value || 0); refreshFunding(); return;
      }
      fstate.funding.amount = +f.amount.value || 0; refreshFunding(false);
    },
    'worker-payment'(f, el) {
      if (el && el.name === 'wid') { const cs = currentSite(f.wid.value); if (cs) f.pid.value = cs; }
      if (el && (el.name === 'wid' || el.name === 'pid')) {
        const l = ledgerNow(f.wid.value, f.pid.value);
        f.querySelector('[data-out="wl"]').innerHTML = wlBox(f.wid.value, f.pid.value);
        if (f.kind.value === 'salary' && !fstate.edit) f.amount.value = Math.max(0, l.due) || '';
        f.querySelector('[data-recover]').hidden = !(f.kind.value === 'salary' && l.advBal > 0);
        initFunding(f.pid.value, +f.amount.value || 0); refreshFunding(); return;
      }
      fstate.funding.amount = +f.amount.value || 0; refreshFunding(false);
    },
    site(f, el) {
      if (el && el.dataset.dname !== undefined) { const d = fstate.docs[+el.dataset.dname]; if (d) d.name = el.value; return; }
      if (el && el.dataset.dkind !== undefined) { const d = fstate.docs[+el.dataset.dkind]; if (d) d.kind = el.value; return; }
      const bl = f.querySelector('[data-out="blakh"]'); const bv = +f.budget.value || 0; if (bl) bl.textContent = bv ? `${inrK(bv)} · ${inr(bv)}` : 'Estimated cost of the whole project';
      const c = f.client.value ? person(f.client.value) : null; const h = f.querySelector('[data-out="clhint"]');
      if (el && el.name === 'client' && c) { fstate.client = c.id; f.cphone.value = c.phone || ''; f.caddress.value = c.address || c.place || ''; f.cnotes.value = c.notes || ''; }
      if (h) h.textContent = c ? `${c.name}: saved details are filled in below` : 'Choose a client, or tap + to add a new one';
      const b = sum(LIST.categories, (ct) => +f['b_' + ct.id].value || 0); const tot = +f.budget.value || 0;
      const o = f.querySelector('[data-out="bsum"]'); if (o) o.textContent = tot ? `Categories add up to ${inr(b)} of ${inr(tot)}${b !== tot ? ` (difference ${inr(tot - b)})` : ' ✓'}` : '';
    },
  };
  const FORM_RADIO = {
    material(f, v) { f.paid.value = v; FORM_UPDATE.material(f); },
    receipt(f, v) {
      if (v) f.type.value = v; const type = f.type.value; const loan = type !== 'revenue';
      f.querySelector('[data-out="typehint"]').textContent = loan ? LOAN_HINT : INCOME_HINT;
      f.querySelector('[data-out="fromlbl"]').textContent = loan ? t('Lent by') : t('Client');
      const keep = f.person.value; const opts = rcPeople(type, f.pid.value);
      f.person.innerHTML = opts.map(([id, l]) => `<option value="${id}">${esc(l)}</option>`).join('');
      f.person.value = opts.some(([id]) => id === keep) && !v ? keep : (loan ? ownerId() : (proj(f.pid.value).client || (opts[0] || [''])[0]));
    },
    'worker-payment'(f, v) { f.kind.value = v; const l = ledgerNow(f.wid.value, f.pid.value); if (!fstate.edit) f.amount.value = v === 'salary' ? Math.max(0, l.due) || '' : ''; f.desc.value = v === 'salary' ? `Wages up to ${dFmt(TODAY)}` : ''; f.querySelector('[data-recover]').hidden = !(v === 'salary' && l.advBal > 0); fstate.funding.amount = +f.amount.value || 0; refreshFunding(false); },
  };

  // ---------- error messages, shown under the field they are about ----------
  // where the message goes when the name is not an ordinary field
  const ERR_AT = {
    ww: (f) => f.querySelector('.wg-pick'), total: (f) => f.querySelector('.wg-tl'), pw: (f) => f.querySelector('.pool-sum'),
    funding: (f) => f.querySelector('[data-funding] .sel-wrap, [data-funding] select') || f.querySelector('[data-funding]'), docs: (f) => f.querySelector('[data-docdraft]'),
  };
  // changing one of these can also settle the message on another field
  const ERR_WITH = { start: ['expectedEnd'], qty: ['amount'], rate: ['amount'], mat: ['amount'], amount: ['funding', 'recover'], recover: ['amount'], client: ['cphone'], each: ['ww', 'total'], ww: ['total'], fund_person: ['funding'] };
  let errNo = 1;
  function clearErrs(f, names) {
    f.querySelectorAll('.f-err').forEach((m) => { if (names && !names.includes(m.dataset.for)) return; f.querySelectorAll(`[aria-describedby="${m.id}"]`).forEach((x) => { x.removeAttribute('aria-invalid'); x.removeAttribute('aria-describedby'); }); const b = m.closest('.has-err'); if (b) b.classList.remove('has-err'); m.remove(); });
  }
  function showErrs(f, errs) {
    clearErrs(f); let first = null;
    for (const [name, msg] of Object.entries(errs)) {
      if (!msg) continue; const own = f.elements[name]; const el = own instanceof Element ? own : null;
      const m = document.createElement('span'); m.className = 'f-err'; m.dataset.for = name; m.id = `err-${errNo++}`; m.setAttribute('role', 'alert'); m.innerHTML = `${icon('alert', 13)}<span>${esc(t(msg))}</span>`;
      const row = el && el.closest('.wg-r'); const special = ERR_AT[name] && ERR_AT[name](f); const at = special || (row ? row.querySelector('.wg-who') : el && (el.closest('.sel-add, .ph-in, .pin-in') || el));
      if (!at) { const e = f.querySelector('.form-err'); if (e) e.innerHTML = m.innerHTML; continue; }
      if (row || ['total', 'pw'].includes(name)) at.append(m); else at.after(m);
      const box = m.closest('.field, .wg-r, .wg-total, .pool-sum'); if (box) box.classList.add('has-err');
      if (el) { el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', m.id); const d = el.closest('details'); if (d) d.open = true; }
      if (!first || (first.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_PRECEDING)) first = m;
    }
    if (!first) return false;
    // the page stays where it is, unless the field cannot be seen
    const sc = first.closest('.scroll, .sheet, .sheet-body, #lock') || app; const v = sc.getBoundingClientRect(); const box = (first.closest('.field, .wg-r') || first).getBoundingClientRect(); const foot = f.querySelector('.form-actions');
    const low = foot && foot.getBoundingClientRect().top < v.bottom && getComputedStyle(foot).position === 'sticky' ? foot.getBoundingClientRect().top : v.bottom;
    if (box.top < v.top + 50 || first.getBoundingClientRect().bottom > low) (first.closest('.field, .wg-r') || first).scrollIntoView({ block: 'center', behavior: 'smooth' });
    return true;
  }
  function formError(f, msg, name = '_') { if (!msg) { clearErrs(f); return true; } showErrs(f, { [name]: msg }); return false; }
  // a message for every required field that is still empty
  function need(f, names) {
    const e = {}; for (const n of names) { const el = f.elements[n]; if (!el || !String(el.value).trim()) e[n] = el && el.tagName === 'SELECT' ? 'Please choose one.' : el && el.type === 'date' ? 'Please choose a date.' : 'Please fill this in.'; } return e;
  }
  for (const ev of ['input', 'change']) document.addEventListener(ev, (e) => {
    const el = e.target; const f = el.closest && el.closest('form'); if (!f || !f.querySelector('.f-err')) return;
    const n = el.name || ''; clearErrs(f, [n, ...(ERR_WITH[n] || []), ...(/^a_/.test(n) ? ['total'] : [])]);
  }, true);
  // leaves the form once the entry is safely on this device
  const done = (msg) => { const f = app.querySelector('form[data-form]'); if (f) f.dataset.sent = 1; lastSave.then(() => { toast(isOnline() ? t(msg) : `${t(msg)} · ${t('saved offline')}`); setTimeout(back, 120); }, () => { if (f) delete f.dataset.sent; }); };

  const FORM_SUBMIT = {
    material(f) {
      const e = need(f, ['pid', 'mat']);
      const qty = +f.qty.value || 0; const m = mat(f.mat.value); const amount = Math.round(+f.amount.value || 0);
      if (qty < 0) e.qty = 'This cannot be below zero.'; if (+f.rate.value < 0) e.rate = 'This cannot be below zero.';
      if (amount <= 0 && !e.qty && !e.rate) e.amount = 'Enter the total amount, or the quantity and rate.';
      if (showErrs(f, e)) return;
      const old = editing('materialReceipts'); const oldPay = old && paidWith(old.id);
      const rate = qty ? +f.rate.value || Math.round((amount / qty) * 100) / 100 : 0; const paid = f.paid.value === 'yes';
      if (paid) { fstate.funding.amount = amount; const a = allocation(); if (a.error) return formError(f, a.error, 'funding'); }
      const rec = keepRec('materialReceipts', old, 'MR', { pid: f.pid.value, sid: f.sid.value || NO_SUP.id, date: f.date.value || today(), invoice: f.invoice.value.trim(), vehicle: f.vehicle.value.trim().toUpperCase(), items: [{ mat: m.id, qty, unit: m.unit, rate, amount }], amount, attachment: f.attachment.value || undefined });
      if (paid) {
        const pay = { id: oldPay ? oldPay.id : newId('PY'), pid: rec.pid, date: rec.date, amount, kind: 'supplier', cat: 'materials', sid: rec.sid, rid: rec.id, desc: rec.sid === NO_SUP.id ? `Payment for ${m.short}` : `Payment to ${supplier(rec.sid).name} – ${rec.invoice || m.short}`.slice(0, 300), mode: f.mode.value };
        saveFunding(pay); if (oldPay) editRec('payments', oldPay.id, pay); else addRec('payments', pay);
      } else if (oldPay) removeEntry('payments', oldPay.id);
      if (ui.matSite && ui.matSite !== rec.pid) ui.matSite = rec.pid; // show the new entry in the list
      Object.assign(ui, { matGroup: 'All', matPick: '', matQuery: '', matSearch: false });
      commit(`${old ? 'Material changed' : 'Material'} – ${m.short}${qty ? ' ' + qtyFmt(qty, m.unit) : ''}, ${proj(rec.pid).name}`); done('Material saved');
    },
    expense(f) {
      const tr = f.cat.value === 'transport';
      const e = need(f, tr ? ['pid', 'vehicle', 'date', 'paidTo'] : ['pid', 'desc', 'date']);
      if (!(+f.amount.value > 0)) e.amount = 'Enter an amount above zero.';
      if (showErrs(f, e)) return;
      const notes = f.notes.value.trim(); const vehicle = tr ? f.vehicle.value.trim() : '';
      const desc = tr ? `${vehicle} – ${(notes.split('\n')[0] || 'hire').slice(0, 70)}` : f.desc.value.trim();
      const old = editing('payments');
      const pay = { pid: f.pid.value, date: f.date.value, amount: Math.round(+f.amount.value), kind: 'expense', cat: f.cat.value, desc, mode: f.mode.value, attachment: f.attachment.value || undefined,
        vehicle: vehicle || undefined, paidTo: f.paidTo.value.trim() || undefined, paidToInfo: (tr && f.paidToInfo.value.trim()) || undefined, notes: notes || undefined };
      keepRec('payments', old, 'PY', pay); commit(`${old ? 'Expense changed' : 'Expense'} – ${pay.desc} ${inr(pay.amount)}`); done('Expense saved');
    },
    receipt(f) {
      const e = need(f, ['pid', 'person', 'date']); if (!(+f.amount.value > 0)) e.amount = 'Enter an amount above zero.'; if (showErrs(f, e)) return;
      const loan = f.type.value !== 'revenue';
      const old = editing('receipts'); const r = keepRec('receipts', old, 'RC', { pid: f.pid.value, person: f.person.value, date: f.date.value, amount: Math.round(+f.amount.value), type: f.type.value, mode: f.mode.value, ref: f.ref.value.trim(), note: f.note.value.trim() || (loan ? 'Own money / loan' : 'Client payment') });
      if (loan) { ui.fundsTabPid = r.pid; ui.fundsTab = 'loans'; } // back on the site, show the loan just added
      commit(`${old ? 'Funds changed' : 'Funds received'} – ${person(r.person).name} ${inr(r.amount)}`); done('Funds recorded');
    },
    'supplier-payment'(f) {
      const e = need(f, ['sid', 'pid', 'date']); if (!(+f.amount.value > 0)) e.amount = 'Enter an amount above zero.'; if (showErrs(f, e)) return;
      fstate.funding.amount = Math.round(+f.amount.value); const a = allocation(); if (a.error) return formError(f, a.error, 'funding');
      const old = editing('payments'); const pay = { id: old ? old.id : newId('PY'), pid: f.pid.value, date: f.date.value, amount: Math.round(+f.amount.value), kind: 'supplier', cat: 'materials', sid: f.sid.value, desc: `Payment to ${supplier(f.sid.value).name}`, mode: f.mode.value, ref: f.ref.value.trim() };
      saveFunding(pay); if (old) editRec('payments', old.id, pay); else addRec('payments', pay); commit(`${old ? 'Supplier payment changed' : 'Supplier payment'} – ${supplier(pay.sid).name} ${inr(pay.amount)}`); done('Payment saved');
    },
    'worker-payment'(f) {
      if (showErrs(f, need(f, ['wid', 'pid', 'date']))) return;
      const amount = Math.round(+f.amount.value || 0); const rec = Math.round(+(f.recover && !f.querySelector('[data-recover]').hidden ? f.recover.value : 0) || 0);
      const old = editing('payments'); const oldRec = old && db.adjustments.find((x) => x.payId === old.id); const l = ledgerNow(f.wid.value, f.pid.value);
      if (amount < 0 || (!amount && !rec)) return formError(f, 'Enter an amount above zero.', 'amount'); if (rec < 0) return formError(f, 'This cannot be below zero.', 'recover');
      if (rec > l.advBal) return formError(f, t('Advance balance is only {x}.').replace('{x}', inr(l.advBal)), 'recover');
      if (f.kind.value === 'salary' && amount + rec > Math.max(0, l.due)) return formError(f, t('Wages due are {x}. Pay the rest as an advance.').replace('{x}', inr(l.due)), 'amount');
      if (amount) { fstate.funding.amount = amount; const a = allocation(); if (a.error) return formError(f, a.error, 'funding'); }
      if (old && !amount) return formError(f, 'Enter an amount above zero.', 'amount'); const payId = old ? old.id : newId('PY');
      if (amount) { const pay = { id: payId, pid: f.pid.value, date: f.date.value, amount, kind: f.kind.value, cat: 'labour', wid: f.wid.value, desc: f.desc.value.trim() || (f.kind.value === 'advance' ? 'Advance' : 'Wages'), mode: f.mode.value }; saveFunding(pay); if (old) editRec('payments', old.id, pay); else addRec('payments', pay); }
      if (rec) { const v = { pid: f.pid.value, wid: f.wid.value, date: f.date.value, amount: rec, desc: 'Advance recovered from wages', payId: amount ? payId : null }; if (oldRec) editRec('adjustments', oldRec.id, v); else addRec('adjustments', { id: newId('AD'), ...v }); } else if (oldRec) delRec('adjustments', oldRec.id);
      commit(`${f.kind.value === 'advance' ? 'Advance' : 'Wages'} – ${worker(f.wid.value).name} ${inr(amount)}`); done('Payment saved');
    },
    site(f) {
      const e = need(f, ['name', 'location', 'start', 'expectedEnd', 'client', 'cphone']);
      if (!(+f.area.value >= 1)) e.area = 'Enter the area in sq ft (a whole number above 0).';
      if (!e.start && !e.expectedEnd && f.expectedEnd.value < f.start.value) e.expectedEnd = 'This must be after the start date.';
      if (!(+f.budget.value >= 1)) e.budget = 'Enter the total project budget in rupees.';
      const pct = +f.progress.value; if (!(pct >= 0 && pct <= 100)) e.progress = 'Enter a number from 0 to 100.';
      const phone = normPhone(f.cphone.value); if (!phone && !e.cphone) e.cphone = PHONE_ERR;
      const dupe = db.projects.find((x) => x.id !== fstate.id && x.name.trim().toLowerCase() === f.name.value.trim().toLowerCase());
      if (dupe) e.name = 'A site with this name already exists.';
      if (showErrs(f, e)) return;
      if ((fstate.docs || []).some((d) => !d.res && !d.err)) return formError(f, 'Wait a moment: photos are still being compressed.', 'docs');
      const c = person(f.client.value); const cinfo = { phone, address: f.caddress.value.trim(), notes: f.cnotes.value.trim() };
      if (c.phone !== cinfo.phone || (c.address || c.place || '') !== cinfo.address || (c.notes || '') !== cinfo.notes) editRec('people', c.id, cinfo);
      const budget = Math.round(+f.budget.value);
      const bud = splitBudget(budget, Object.fromEntries(LIST.categories.map((ct) => [ct.id, f['b_' + ct.id].value])), LIST.categories); // blank categories share what is left
      const fields = { name: f.name.value.trim(), location: f.location.value.trim(), desc: f.desc.value.trim(), area: Math.round(+f.area.value || 0), client: c.id, start: f.start.value, expectedEnd: f.expectedEnd.value, budget, progress: Math.round(pct) };
      const editing = fstate.id; const pid = editing || newId('P');
      const docs = (fstate.docs || []).filter((d) => d.res);
      const nd = docs.length ? ` (${docs.length} ${docs.length === 1 ? 'document' : 'documents'})` : '';
      if (editing) {
        fields.status = f.status.value; fields.actualEnd = fields.status === 'completed' ? (proj(editing).actualEnd || TODAY) : null; if (fields.status === 'completed') fields.progress = 100;
        editRec('projects', editing, { ...fields, budgets: bud }); docs.forEach((d) => addSiteFile(pid, d));
        commit(`Site updated – ${fields.name}${nd}`);
      } else {
        addRec('projects', { id: pid, ...fields, actualEnd: null, status: 'active', budgets: bud }); docs.forEach((d) => addSiteFile(pid, d));
        commit(`New site – ${fields.name}${nd}`);
      }
      const btn = f.querySelector('[type="submit"]'); btn.disabled = true; btn.textContent = t('Saving…'); lastSave.catch(() => { btn.disabled = false; btn.textContent = t('Save'); delete f.dataset.sent; });
      f.dataset.sent = 1; lastSave.then(() => {
        const msg = (editing ? 'Site updated' : 'Site added') + (docs.length ? ` with ${docs.length} ${docs.length === 1 ? 'document' : 'documents'}` : '');
        fstate.docs = []; toast(isOnline() ? msg : msg + ' · saved offline');
        if (editing) setTimeout(back, 120); else replaceTo(`#/site/${pid}${docs.length ? '/docs' : ''}`);
      }, () => {});
    },
    worker(f) {
      const e = need(f, ['name']); if (!(+f.wage.value > 0)) e.wage = 'Enter an amount above zero.'; if (f.phone.value.trim() && !normPhone(f.phone.value)) e.phone = PHONE_ERR; if (showErrs(f, e)) return;
      const w = addRec('workers', { id: newId('W'), name: f.name.value.trim(), trade: f.trade.value, wage: Math.round(+f.wage.value), phone: f.phone.value.trim(), joined: TODAY, from: f.from.value.trim(), ...(f.photo.value ? { photo: f.photo.value } : {}) });
      if (f.pid.value) addRec('assignments', { id: newId('AS'), wid: w.id, pid: f.pid.value, from: TODAY, to: null });
      commit(`New worker – ${w.name}`); done('Worker added');
    },
    supplier(f) {
      const e = need(f, ['name', 'phone', 'address']);
      const phone = normPhone(f.phone.value); if (!phone && !e.phone) e.phone = PHONE_ERR;
      if (db.suppliers.some((x) => x.name.trim().toLowerCase() === f.name.value.trim().toLowerCase())) e.name = 'A supplier with this name already exists.';
      const g = f.gstin.value.trim().toUpperCase(); if (g && !isGstin(g)) e.gstin = 'GSTIN format looks wrong (e.g. 32ABCDE1234F1Z5).';
      if (showErrs(f, e)) return;
      const s = addRec('suppliers', { id: newId('S'), name: f.name.value.trim(), contact: f.contact.value.trim(), phone, address: f.address.value.trim(), gstin: g, deals: f.deals.value.trim() });
      commit(`New supplier – ${s.name}`); f.dataset.sent = 1;
      if (route().q.return && drafts.has(returnHash)) { pendingPick = { hash: returnHash, field: 'sid', value: s.id }; toast(`${s.name} added and selected`); if (depth > 0) back(); else replaceTo(returnHash); return; }
      done('Supplier added');
    },
    person(f) {
      const e = need(f, ['name']); if (f.phone.value.trim() && !normPhone(f.phone.value)) e.phone = PHONE_ERR; if (showErrs(f, e)) return;
      const p = addRec('people', { id: newId('PP'), name: f.name.value.trim(), role: f.role.value, phone: f.phone.value.trim(), place: f.place.value.trim() });
      commit(`New person – ${p.name}`); done('Person added');
    },
    // one payment for the day, plus a row for each worker who worked
    wages(f) {
      const { pid, date } = fstate; if (!f.total) return formError(f, 'Add workers to this site first.', 'ww');
      const on = [...f.querySelectorAll('[name="ww"]:checked')].map((b) => b.value); const amount = Math.round(+f.total.value || 0);
      const e = {}; if (!on.length) e.ww = 'Select the workers who worked on this day.';
      const part = (id) => (f.each.checked ? Math.round(+f['a_' + id].value || 0) : 0);
      for (const id of on) if (part(id) < 0) e['a_' + id] = 'This cannot be below zero.';
      if (!(amount > 0)) e.total = 'Enter the total wages paid.'; if (showErrs(f, e)) return;
      const add = sum(on, part); if (add > amount) return formError(f, t('The amounts for each worker add up to {x}, more than the total.').replace('{x}', inr(add)), 'total');
      const ex = dayEntry(pid, date); const desc = `Daily wages – ${on.length} worker${on.length === 1 ? '' : 's'}`; const id = ex ? ex.id : dayId('DW', date, pid); const attachment = f.attachment.value;
      if (ex) editRec('payments', id, { amount, mode: f.mode.value, desc, attachment }); else addRec('payments', { id, pid, date, amount, kind: 'wages', cat: 'labour', desc, mode: f.mode.value, common: true, attachment });
      for (const a of ex ? dayCrew(ex) : []) if (!on.includes(a.wid)) delRec('attendance', a.id);
      for (const wid of on) { const a = attOn(wid, pid, date); const v = { status: a && a.day ? a.status : 'present', wage: 0, amt: part(wid), day: id }; if (a) editRec('attendance', a.id, v, true); else addRec('attendance', { id: dayId('AT', date, pid, wid), pid, wid, date, ...v }); }
      ui.wgKeep = null; commit(`Wages – ${proj(pid).name}, ${dFmt(date)} (${on.length} workers, ${inr(amount)})`); done('Wages saved');
    },
  };

  function editAllocation(id) {
    const p = db.payments.find((x) => x.id === id); if (!p) return;
    fstate = { kind: 'alloc', id }; initFunding(p.pid, p.amount, p.funding, p.id); fstate.funding.paidBy = p.paidBy || ownerId();
    openSheet(`<form data-form="alloc" class="form"><p class="muted">${inr(p.amount)} · ${esc(p.desc || '')} · ${dFmt(p.date)}</p><div data-funding>${fundingHtml()}</div><div class="form-err" role="alert"></div><button class="btn primary block" type="submit">${t('Save')}</button></form>`, { title: t('Expense Allocation') });
  }
  FORM_SUBMIT.alloc = (f) => {
    const a = allocation(); if (a.error) return formError(f, a.error, 'funding');
    const p = db.payments.find((x) => x.id === fstate.id);
    const pay = { ...p }; saveFunding(pay);
    editRec('payments', p.id, { funding: pay.funding, paidBy: pay.paidBy }); commit(`Allocation updated – ${inr(p.amount)} on ${dFmt(p.date)}`);
    closeSheet(); ui.fundsPay = p.id; render({ keepScroll: true });
    const ok = document.getElementById('alloc-ok'); if (ok) ok.innerHTML = `<div class="ok-banner">${icon('check', 20)} ${t('Allocation Updated Successfully')}</div>`;
    toast(t('Allocation Updated Successfully'));
  };

  // ---------- correcting a saved entry: the same form, filled in ----------
  const paidWith = (rid) => db.payments.find((p) => p.rid === rid);
  // the worker's figures without the payment that is being edited
  function ledgerNow(wid, pid) { const l = { ...workerLedger(wid, pid) }; const p = fstate.edit && db.payments.find((x) => x.id === fstate.edit); if (p && p.wid === wid && p.pid === pid) { const a = db.adjustments.find((x) => x.payId === p.id); const got = a ? a.amount : 0; l.due += got + (p.kind === 'salary' ? p.amount : 0); l.advBal += got; } return l; }
  const dueNow = (sid, pid) => { const p = fstate.edit && db.payments.find((x) => x.id === fstate.edit); return Math.max(0, supplierStats(sid, pid).due + (p && p.sid === sid && p.pid === pid ? p.amount : 0)); };
  const EDITS = {
    expense: ['payments', 'Edit expense', fExpense, (x) => ({ site: x.pid, cat: x.cat }), (x) => ({ vehicle: x.vehicle, desc: x.cat === 'transport' ? '' : x.desc, date: x.date, amount: x.amount, paidTo: x.paidTo, paidToInfo: x.paidToInfo, notes: x.notes, mode: x.mode })],
    receipt: ['receipts', 'Edit funds received', fReceipt, (x) => ({ site: x.pid, type: x.type }), (x) => ({ person: x.person, date: x.date, amount: x.amount, mode: x.mode, ref: x.ref, note: x.note })],
    'supplier-payment': ['payments', 'Edit supplier payment', fSupplierPay, (x) => ({ supplier: x.sid, site: x.pid }), (x) => ({ sid: x.sid, pid: x.pid, date: x.date, amount: x.amount, mode: x.mode, ref: x.ref })],
    'worker-payment': ['payments', 'Edit worker payment', fWorkerPay, (x) => ({ worker: x.wid, kind: x.kind }), (x) => ({ wid: x.wid, pid: x.pid, date: x.date, amount: x.amount, mode: x.mode, desc: x.desc, recover: (db.adjustments.find((a) => a.payId === x.id) || {}).amount })],
    material: ['materialReceipts', 'Edit material', fMaterial, (x) => ({ site: x.pid }), (x) => { const it = x.items[0]; const p = paidWith(x.id); return { mat: it.mat, qty: it.qty || '', rate: it.rate || '', amount: x.amount, date: x.date, sid: x.sid, invoice: x.invoice, vehicle: x.vehicle, paid: p ? 'yes' : 'no', mode: p ? p.mode : 'Cash' }; }],
  };
  function vEdit(kind, id) {
    const [tb, title, form, q] = EDITS[kind] || []; const x = tb && db[tb].find((y) => y.id === id); if (!x || x.opening) return vNotFound();
    const v = form(q(x)); return { ...v, html: v.html.replace(/<h1>.*?<\/h1>/, `<h1>${t(title)}</h1>`) };
  }
  function fillEdit(f, kind, id) {
    const [tb, , , , vals] = EDITS[kind]; const x = db[tb].find((y) => y.id === id); fstate.edit = id;
    const name = { pid: (v) => proj(v).name, wid: (v) => worker(v).name, sid: (v) => supplier(v).name, person: (v) => person(v).name };
    for (const [n, v] of Object.entries(vals(x))) { const el = f.elements[n]; if (!el) continue; if (el.tagName === 'SELECT' && ![...el.options].some((o) => o.value === String(v))) el.add(new Option(name[n] ? name[n](v) : v, v)); el.value = v ?? ''; }
    if (x.attachment && f.attachment) { f.attachment.value = x.attachment; const pv = f.querySelector('.att-prev'); if (pv) { showShot(pv, x.attachment); pv.hidden = false; } }
    const pay = kind === 'material' ? paidWith(id) : x.kind ? x : null;
    fstate.editPay = pay ? pay.id : undefined;
    if (fstate.funding) { initFunding(x.pid, x.amount, pay && pay.funding); if (pay && pay.paidBy) fstate.funding.paidBy = pay.paidBy; refreshFunding(); }
    if (kind === 'material') { fstate.amtManual = x.amount !== materialAmount(x.items[0].qty, x.items[0].rate); if (!pay && receiptDue(x) < x.amount) f.querySelector('[data-radio="paid"]').insertAdjacentHTML('afterend', `<span class="hint">${t('Paid so far through supplier payments')}: ${inr(x.amount - receiptDue(x))}</span>`); }
    if (kind === 'worker-payment') { const l = ledgerNow(x.wid, x.pid); f.querySelector('[data-recover]').hidden = !(x.kind === 'salary' && l.advBal > 0); f.recover.max = l.advBal; }
    if (kind === 'supplier-payment') f.querySelector('[data-out="due"]').innerHTML = `${t('Outstanding without this payment')}: <b>${inr(dueNow(x.sid, x.pid))}</b>`;
    if (kind === 'expense' && FORM_UPDATE.expense) FORM_UPDATE.expense(f);
  }
  // everything recorded together with an entry goes with it
  function removeEntry(tb, id) {
    const x = db[tb].find((y) => y.id === id); if (!x) return;
    if (tb === 'materialReceipts') db.payments.filter((p) => p.rid === id).forEach((p) => removeEntry('payments', p.id));
    if (tb === 'payments') { for (const k of ['receipts', 'adjustments']) db[k].filter((y) => y.payId === id).forEach((y) => delRec(k, y.id)); if (x.kind === 'wages') dayCrew(x).forEach((a) => delRec('attendance', a.id)); }
    delRec(tb, id);
  }
  function entryText(kind, x) { return kind === 'material' ? `${mat(x.items[0].mat).short} ${inr(x.amount)}` : kind === 'receipt' ? `${person(x.person).name} ${inr(x.amount)}` : `${x.kind === 'supplier' ? supplier(x.sid).name : x.wid ? worker(x.wid).name : x.desc || catName(x.cat)} ${inr(x.amount)}`; }
  function askDelete(kind, id) {
    const x = db[EDITS[kind][0]].find((y) => y.id === id); if (!x) return;
    const also = [kind === 'material' && paidWith(id) && 'The payment recorded with it is deleted too.', db.receipts.some((r) => r.payId === id || (kind === 'material' && paidWith(id) && r.payId === paidWith(id).id)) && 'The loan recorded with it is deleted too.', db.adjustments.some((a) => a.payId === id) && 'The advance recovered with it is deleted too.'].filter(Boolean);
    openSheet(`<p>${t('Delete this entry?')} <b>${esc(entryText(kind, x))}</b>, ${dFmt(x.date)}</p>${also.map((m) => `<p class="note">${icon('info', 14)} ${t(m)}</p>`).join('')}<p class="muted small">${t('You can bring it back from Recent Activity.')}</p>
      <div class="two"><button class="btn ghost" data-act="close-sheet">${t('Cancel')}</button><button class="btn danger" data-act="entry-del-yes" data-kind="${kind}" data-id="${id}">${t('Delete')}</button></div>`, { title: t('Delete entry') });
  }

  // ---------- opening figures: once for a site that was already running before the app ----------
  const openOf = (pid) => ({ funds: byP('receipts', pid).filter((x) => x.opening), dues: byP('materialReceipts', pid).filter((x) => x.opening), pays: byP('payments', pid).filter((x) => x.opening) });
  const OPEN_ROWS = {
    funds: ['Received from', () => db.people.map((x) => [x.id, `${x.name} (${x.role})`])],
    dues: ['Supplier', () => db.suppliers.filter((x) => x.id !== NO_SUP.id).map((x) => [x.id, x.name])],
    adv: ['Worker', () => db.workers.map((x) => [x.id, `${x.name} – ${x.trade}`])],
  };
  let rowNo = 0;
  const openRow = (k, who = '', amount = '') => { const n = ++rowNo; return `<div class="op-row" data-n="${n}">${field('', sel(`${k}_who_${n}`, [['', t(OPEN_ROWS[k][0]) + '…']].concat(OPEN_ROWS[k][1]()), who, `aria-label="${t(OPEN_ROWS[k][0])}"`))}${field('', inp(`${k}_amt_${n}`, 'number', amount, `min="0" step="1" inputmode="numeric" aria-label="${t('Amount')}"`), '', 'op-amt')}<button type="button" class="icon-btn" data-act="op-del" aria-label="${t('Remove')}">${icon('x', 16)}</button></div>`; };
  function fOpening(pid) {
    const p = proj(pid); if (!p) return vNotFound(); const o = openOf(pid); const any = o.funds.concat(o.dues, o.pays); fstate = { kind: 'opening', pid };
    const due = sum(o.dues, (x) => x.amount); const cost = (id) => { const v = sum(o.pays.filter((x) => x.kind === 'expense' && x.cat === id), (x) => x.amount) + (id === 'materials' ? due : 0); return v || ''; };
    const rows = (k, list) => `<div data-rows="${k}">${list.map(([w, a]) => openRow(k, w, a)).join('')}</div><button type="button" class="add-cat" data-act="op-add" data-k="${k}">${icon('plus', 16)} ${t({ funds: 'Add a person', dues: 'Add a supplier', adv: 'Add a worker' }[k])}</button>`;
    return formShell(t('Opening figures'), 'opening', `<p class="note">${icon('info', 14)} ${t('For a site that was running before you used the app. Enter the totals once; older bills are not needed one by one.')}</p>
      <div class="fixed-site">${icon('sites', 16)}<b>${esc(p.name)}</b></div>
      ${field(t('Totals up to this date') + ' *', inp('date', 'date', any[0] ? any[0].date : TODAY, `max="${TODAY}"`))}
      <fieldset class="fs"><legend>${icon('rupee', 16)} ${t('Funds received')}</legend>${rows('funds', o.funds.map((x) => [x.person, x.amount]))}</fieldset>
      <fieldset class="fs"><legend>${icon('receipt', 16)} ${t('Cost so far')}</legend><div class="cat-list">${LIST.categories.map((c) => field(catName(c.id), inp('c_' + c.id, 'number', cost(c.id), 'min="0" step="1" inputmode="numeric"'), c.id === 'materials' ? t('Include what is not paid yet') : '')).join('')}</div></fieldset>
      <fieldset class="fs"><legend>${icon('truck', 16)} ${t('Still to pay suppliers')}</legend>${rows('dues', o.dues.map((x) => [x.sid, x.amount]))}</fieldset>
      <fieldset class="fs"><legend>${icon('users', 16)} ${t('Advances with workers')}</legend>${rows('adv', o.pays.filter((x) => x.kind === 'advance').map((x) => [x.wid, x.amount]))}<p class="hint">${t('Advance given and not yet taken back from wages')}</p></fieldset>
      <div class="card op-sum" data-out="opsum"></div>`);
  }
  const opRows = (f, k) => [...f.querySelectorAll(`[data-rows="${k}"] .op-row`)].map((d) => { const n = d.dataset.n; return { n, who: f.elements[`${k}_who_${n}`].value, amount: Math.round(+f.elements[`${k}_amt_${n}`].value || 0) }; });
  FORM_UPDATE.opening = (f) => {
    const funds = sum(opRows(f, 'funds'), (x) => x.amount); const cost = sum(LIST.categories, (c) => Math.round(+f['c_' + c.id].value || 0)); const due = sum(opRows(f, 'dues'), (x) => x.amount); const adv = sum(opRows(f, 'adv'), (x) => x.amount); const left = funds - (cost - due) - adv;
    f.querySelector('[data-out="opsum"]').innerHTML = kv([[t('Funds received'), inr(funds)], [t('Cost so far'), inr(cost)], [t('Paid out, with advances'), inr(cost - due + adv)], [t('Money left on that date'), `<span class="${left < 0 ? 'neg' : 'pos'}">${inr(left)}</span>`, 'tot']]);
  };
  FORM_SUBMIT.opening = (f) => {
    const { pid } = fstate; const e = need(f, ['date']); const set = {};
    for (const k of Object.keys(OPEN_ROWS)) { set[k] = opRows(f, k).filter((x) => x.who || x.amount); const seen = new Set(); for (const x of set[k]) { if (!x.who) e[`${k}_who_${x.n}`] = 'Please choose one.'; else if (seen.has(x.who)) e[`${k}_who_${x.n}`] = 'Already in the list above.'; if (!(x.amount > 0)) e[`${k}_amt_${x.n}`] = 'Enter an amount above zero.'; seen.add(x.who); } }
    const cost = {}; for (const c of LIST.categories) { cost[c.id] = Math.round(+f['c_' + c.id].value || 0); if (cost[c.id] < 0) e['c_' + c.id] = 'This cannot be below zero.'; }
    const due = sum(set.dues, (x) => x.amount); if (due > cost.materials && !e.c_materials) e.c_materials = 'This must include what is still to be paid to suppliers.';
    if (showErrs(f, e)) return;
    const date = f.date.value; const o = openOf(pid); const old = { receipts: o.funds, materialReceipts: o.dues, payments: o.pays }; const kept = new Set();
    const put = (tb, id, rec) => { kept.add(id); const v = { pid, date, opening: true, ...rec }; if (old[tb].some((x) => x.id === id)) editRec(tb, id, v); else addRec(tb, { id, ...v }); };
    for (const x of set.funds) put('receipts', `OF${pid}${x.who}`, { person: x.who, amount: x.amount, type: person(x.who).role === 'Client' || proj(pid).client === x.who ? 'revenue' : 'investment', mode: 'Opening', note: 'Opening figures' });
    for (const x of set.dues) put('materialReceipts', `OD${pid}${x.who}`, { sid: x.who, amount: x.amount, note: 'Opening figures', items: [{ mat: null, qty: 0, unit: null, rate: 0, amount: x.amount }] });
    for (const c of LIST.categories) { const a = cost[c.id] - (c.id === 'materials' ? due : 0); if (a > 0) put('payments', `OC${pid}${c.id}`, { kind: 'expense', cat: c.id, amount: a, mode: 'Opening', desc: 'Opening figures' }); }
    for (const x of set.adv) put('payments', `OA${pid}${x.who}`, { kind: 'advance', cat: 'labour', wid: x.who, amount: x.amount, mode: 'Opening', desc: 'Opening figures' });
    for (const [tb, list] of Object.entries(old)) for (const x of list) if (!kept.has(x.id)) delRec(tb, x.id);
    commit(`Opening figures – ${proj(pid).name}`); done('Opening figures saved');
  };

  // ================= exports =================
  function rangedDef(kind, opt) {
    const r = repRange(); const R = withRange(r, () => reportDef(kind, opt));
    if (r) { R.title += ` (${rangeLabel(r)})`; R.summary.unshift(['Period', rangeLabel(r)]); }
    return R;
  }
  function reportDef(kind, opt = {}) {
    const R = { title: '', sub: `Prepared ${dFmt(TODAY)} · ConstructFlow`, summary: [], sections: [] };
    if (kind === 'site' || kind === 'pnl') {
      const pid = opt.site; const s = projectStats(pid); const p = s.p; const r = pnl(pid);
      R.title = kind === 'pnl' ? `${p.name} – ${p.status === 'completed' ? 'Final Profit & Loss Statement' : 'Profit & Loss (draft)'}` : `${p.name} – Site Financial Report`;
      R.summary = [['Site', `${p.name}, ${p.location}`], ['Client', person(p.client).name], ['Status', `${p.status === 'completed' ? 'Completed ' + dFmt(p.actualEnd) : `${siteState(p)[0]}, ${siteProgress(p)}% complete`}`], ['Start', dFmt(p.start)],
        ['Area (sq ft)', p.area || ''], ['Estimated budget', p.budget], ['Income received', r.revenue], ['Partner loans', r.investment], ['Cash paid out', r.cashPaid],
        ['Pending supplier payments', r.supDue], ['Wages due', r.wageDue], ['Advances to recover', r.advBal], ['Final project cost', r.finalCost], [p.status === 'completed' ? 'Profit / Loss' : 'Profit so far', r.profit]];
      if (p.status !== 'completed') R.summary.push(['Budget used %', s.used], [s.over ? 'Over budget by' : 'Remaining budget', Math.abs(s.remaining)]);
      const b = db.projectBudgets[pid] || {};
      R.sections.push({ name: 'Budget vs actual', cols: ['Category', 'Budget', 'Actual', 'Variance', 'Used %'], rows: LIST.categories.map((ct) => [ct.en, b[ct.id] || 0, s.costs[ct.id], (b[ct.id] || 0) - s.costs[ct.id], pct(s.costs[ct.id], b[ct.id] || 0)]), total: ['Total', p.budget, s.cost, p.budget - s.cost, pct(s.cost, p.budget)] });
      R.sections.push({ name: 'Contributions', cols: ['Person', 'Role', 'Received', 'Used', 'Balance'], rows: projectPeople(pid).map((pr) => { const f = personFunds(pr.id, pid); return [pr.name, pr.role, f.received, f.used, f.balance]; }) });
      R.sections.push({ name: 'Supplier outstanding', cols: ['Supplier', 'Purchases', 'Paid', 'Outstanding'], rows: db.suppliers.map((sp) => ({ sp, ...supplierStats(sp.id, pid) })).filter((x) => x.purchases).map((x) => [x.sp.name, x.purchases, x.paid, x.due]) });
      if (kind === 'site') {
        const by = {}; for (const m of byP('materialReceipts', pid)) for (const it of m.items) { (by[it.mat] ||= [0, 0, it.unit]); by[it.mat][0] += it.qty; by[it.mat][1] += it.amount; }
        R.sections.push({ name: 'Materials summary', cols: ['Material', 'Quantity', 'Unit', 'Amount'], rows: Object.entries(by).map(([k, v]) => [mat(k).name, v[0], v[2], v[1]]) });
        R.sections.push({ name: 'Material receipts', cols: ['Date', 'Invoice', 'Supplier', 'Material', 'Qty', 'Unit', 'Rate', 'Amount'], rows: byP('materialReceipts', pid).map((m) => [dFmt(m.date), m.invoice, supplier(m.sid).name, mat(m.items[0].mat).name, m.items[0].qty, m.items[0].unit, m.items[0].rate, m.amount]) });
        R.sections.push({ name: 'Payments', cols: ['Date', 'Type', 'Category', 'Details', 'Mode', 'Paid by', 'Funded by', 'Amount'], rows: byP('payments', pid).map((x) => [dFmt(x.date), x.kind, cat(x.cat).en, x.kind === 'supplier' ? supplier(x.sid).name : x.wid ? `${worker(x.wid).name} – ${x.desc}` : x.desc, x.mode, x.paidBy ? person(x.paidBy).name : '', (x.funding || []).map((f) => `${person(f.person).name} ${f.amount}`).join('; '), x.amount]) });
        R.sections.push({ name: 'Funds received', cols: ['Date', 'Person', 'Type', 'Mode', 'Note', 'Amount'], rows: byP('receipts', pid).map((x) => [dFmt(x.date), person(x.person).name, x.type, x.mode, x.note || x.ref, x.amount]) });
        R.sections.push(workerSection(pid));
      }
    } else if (kind === 'suppliers') {
      R.title = 'Supplier Outstanding Report';
      R.sections.push({ name: 'By supplier & site', cols: ['Supplier', 'GSTIN', 'Site', 'Purchases', 'Paid', 'Outstanding'], rows: db.suppliers.flatMap((sp) => db.projects.map((p) => ({ p, ...supplierStats(sp.id, p.id) })).filter((x) => x.purchases).map((x) => [sp.name, sp.gstin, x.p.name, x.purchases, x.paid, x.due])) });
    } else if (kind === 'workers' || kind === 'worker') {
      R.title = kind === 'worker' ? `Worker Payment Report – ${worker(opt.id).name}` : 'Worker Payment Report';
      if (kind === 'worker') {
        const w = worker(opt.id); R.summary = [['Worker', w.name], ['Trade', w.trade], ['Daily wage', w.wage], ['Phone', w.phone]];
        R.sections.push({ name: 'Site-wise', cols: ['Site', 'Days', 'Earned', 'Wages paid', 'Advances', 'Recovered', 'Advance balance', 'Wages due'], rows: db.projects.map((p) => ({ p, l: workerLedger(w.id, p.id) })).filter((x) => x.l.days || x.l.earned || x.l.advances).map(({ p, l }) => [p.name, l.days, l.earned, l.salary, l.advances, l.recovered, l.advBal, l.due]) });
        R.sections.push({ name: 'Payments', cols: ['Date', 'Site', 'Type', 'Details', 'Mode', 'Amount'], rows: db.payments.filter((x) => x.wid === w.id).map((x) => [dFmt(x.date), proj(x.pid).name, x.kind, x.desc, x.mode, x.amount]) });
      } else R.sections.push(workerSection(null));
    } else if (kind === 'funds') {
      R.title = 'Fund Utilization Report';
      R.sections.push({ name: 'Person & site', cols: ['Person', 'Role', 'Site', 'Received', 'Used', 'Balance'], rows: db.people.flatMap((pr) => db.projects.map((p) => ({ p, ...personFunds(pr.id, p.id) })).filter((x) => x.received || x.used).map((x) => [pr.name, pr.role, x.p.name, x.received, x.used, x.balance])) });
      R.sections.push({ name: 'Paid by someone else', cols: ['Date', 'Site', 'Details', 'Paid by', 'Funded by', 'Amount'], rows: db.payments.filter((x) => x.paidBy && !(x.funding || []).some((f) => f.person === x.paidBy)).map((x) => [dFmt(x.date), proj(x.pid).name, x.desc, person(x.paidBy).name, (x.funding || []).map((f) => person(f.person).name).join(', '), x.amount]) });
    } else if (kind === 'materials') {
      R.title = 'Material Purchase Register';
      R.sections.push({ name: 'Receipts', cols: ['Date', 'Site', 'Supplier', 'Invoice', 'Vehicle', 'Material', 'Qty', 'Unit', 'Rate', 'Amount'], rows: db.materialReceipts.map((m) => [dFmt(m.date), proj(m.pid).name, supplier(m.sid).name, m.invoice, m.vehicle, mat(m.items[0].mat).name, m.items[0].qty, m.items[0].unit, m.items[0].rate, m.amount]) });
    } else if (kind === 'budget') {
      R.title = 'Budget vs Actual – All Sites';
      R.sections.push({ name: 'All sites', cols: ['Site', 'Category', 'Budget', 'Actual', 'Variance', 'Used %'], rows: db.projects.flatMap((p) => LIST.categories.map((ct) => { const b = (db.projectBudgets[p.id] || {})[ct.id] || 0; const a = costs(p.id)[ct.id]; return [p.name, ct.en, b, a, b - a, pct(a, b)]; })) });
      R.sections.push({ name: 'Budget use by site', cols: ['Site', 'Budget', 'Cost to date', 'Used %', 'Remaining'], rows: db.projects.map((p) => { const s = projectStats(p.id); return [p.name, p.budget, s.cost, s.used, s.remaining]; }) });
    } else if (kind === 'expenses') {
      const pr = { cur: null }; const pid = ui.expSite || null; const c = costs(pid);
      R.title = `Expense Report – ${pid ? proj(pid).name : 'All sites'}`;
      R.sections.push({ name: 'By category', cols: ['Category', 'Amount'], rows: LIST.categories.map((ct) => [ct.en, c[ct.id]]), total: ['Total', c.total] });
      const tp = byP('payments', pid).filter((x) => x.kind === 'expense' && x.cat === 'transport' && inRange(x.date, pr.cur)); const g = new Map();
      for (const x of tp) { const k = x.paidTo || 'Not recorded'; const e = g.get(k) || { who: k, info: x.paidToInfo || '', veh: new Set(), n: 0, amt: 0 }; if (x.vehicle) e.veh.add(x.vehicle); e.n++; e.amt += x.amount; g.set(k, e); }
      const gr = [...g.values()].sort((a, b) => b.amt - a.amt);
      if (gr.length) R.sections.push({ name: 'Transport – who was paid', cols: ['Paid to', 'Details', 'Equipment / vehicle', 'Times', 'Amount'], rows: gr.map((e) => [e.who, e.info, [...e.veh].join(', '), e.n, e.amt]), total: ['Total', '', '', sum(gr, (e) => e.n), sum(gr, (e) => e.amt)] });
      R.sections.push({ name: 'Payments', cols: ['Date', 'Site', 'Category', 'Details', 'Paid to', 'Mode', 'Amount'], rows: byP('payments', pid).filter((x) => inRange(x.date, pr.cur)).map((x) => [dFmt(x.date), proj(x.pid).name, cat(x.cat).en, x.desc || '', x.kind === 'supplier' ? supplier(x.sid).name : x.wid ? worker(x.wid).name : x.kind === 'wages' ? dayCrew(x).map((a) => worker(a.wid).name).join(', ') : x.paidTo || '', x.mode, x.amount]) });
    }
    return R;
  }
  function workerSection(pid) {
    const rows = [];
    for (const w of db.workers) for (const p of db.projects) { if (pid && p.id !== pid) continue; const l = workerLedger(w.id, p.id); if (l.days || l.earned || l.advances) rows.push([w.name, w.trade, p.name, w.wage, l.days, l.earned, l.salary, l.advances, l.recovered, l.advBal, l.due]); }
    return { name: 'Workers', cols: ['Worker', 'Trade', 'Site', 'Daily wage', 'Days', 'Earned', 'Wages paid', 'Advances', 'Recovered', 'Advance bal.', 'Wages due'], rows };
  }
  function exportXlsx(R, name) {
    const sheets = [{ name: 'Summary', rows: [[{ v: R.title, bold: true }], [R.sub], [], ...R.summary.map(([k, v]) => [k, v])], widths: [34, 40] }];
    for (const s of R.sections) {
      const rows = [s.cols, ...s.rows]; if (s.total) rows.push(s.total.map((v) => ({ v, bold: true })));
      sheets.push({ name: s.name, rows, boldRows: [0], widths: s.cols.map((c, i) => Math.max(10, Math.min(42, Math.max(c.length, ...s.rows.slice(0, 50).map((r) => String(r[i] ?? '').length)) + 2))) });
    }
    const blob = window.buildXlsx(sheets);
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = (name || R.title).replace(/[^\w\- ]+/g, '').replace(/\s+/g, '_') + '.xlsx';
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    toast('Excel report downloaded');
  }
  function exportPdf(R) {
    const cell = (v) => (typeof v === 'number' ? `<td class="r">${num(v)}</td>` : `<td>${esc(v)}</td>`);
    document.getElementById('print-root').innerHTML = `<div class="pr"><div class="pr-h"><div class="pr-logo">${logo(54)}<b>Construct<span>Flow</span></b></div><div><h1>${esc(R.title)}</h1><p>${esc(R.sub)}</p></div></div>
      ${R.summary.length ? `<table class="pr-sum">${R.summary.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${typeof v === 'number' ? inr(v) : esc(v)}</td></tr>`).join('')}</table>` : ''}
      ${R.sections.map((s) => `<h2>${esc(s.name)}</h2><table><thead><tr>${s.cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${s.rows.map((r) => `<tr>${r.map(cell).join('')}</tr>`).join('')}</tbody>${s.total ? `<tfoot><tr>${s.total.map(cell).join('')}</tr></tfoot>` : ''}</table>`).join('')}
      <p class="pr-f">Amounts in Indian Rupees (₹). Generated by ConstructFlow.</p></div>`;
    setTimeout(() => window.print(), 50);
  }
  const EMBEDDED = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
  function exportChooser(kind, opt) {
    if (EMBEDDED) {
      openSheet(`<p class="muted">${esc(reportDef(kind, opt).title)}</p><p>This shared preview cannot download files or open the print dialog. Open the prototype from its own address (the local copy) to export Excel and PDF reports.</p>`, { title: t('Download Report') });
      return;
    }
    const rg = opt.rng ? ' data-rng="1"' : '';
    openSheet(`<p class="muted">${esc((opt.rng ? rangedDef(kind, opt) : reportDef(kind, opt)).title)}</p><div class="${SHOW_EXCEL ? 'two' : ''}">${SHOW_EXCEL ? `<button class="btn green" data-act="do-export" data-f="x" data-r="${kind}" data-site="${opt.site || ''}" data-id="${opt.id || ''}"${rg}>${icon('sheet', 18)} Excel</button>` : ''}<button class="btn primary" data-act="do-export" data-f="p" data-r="${kind}" data-site="${opt.site || ''}" data-id="${opt.id || ''}"${rg}>${icon('printer', 18)} PDF</button></div><p class="muted small">PDF opens the print dialog: choose “Save as PDF”.</p>`, { title: t('Download Report') });
  }

  // ================= actions =================
  const ACT = {
    back: () => back(),
    fab: () => openSheet(`<div class="qa qa-menu">
      ${qaBtn('data-go="#/new/site"', 'sites', 'Add Site')}${qaBtn('data-go="#/new/receipt"', 'rupee', 'Receive Funds')}${qaBtn('data-go="#/new/expense"', 'receipt', 'Add Expense')}${qaBtn('data-go="#/new/material"', 'cart', 'Add Material')}
      ${qaBtn('data-act="workers-pick"', 'hardhat', 'Add Workers')}${qaBtn('data-act="wages-pick"', 'users', 'Wages')}${qaBtn('data-go="#/new/supplier-payment"', 'truck', 'Pay Supplier')}</div>`, { title: t('Quick Actions'), cls: 'sheet-menu' }),
    'close-sheet': () => closeSheet(),
    bell: () => { if (document.getElementById('np')) closeBell(true); else openBell(); },
    'bell-close': () => closeBell(true),
    // Wages from Home or the + menu: choose the site first (straight in when there is only one active site)
    'wages-pick': (el) => {
      const sites = activeProjects(); if (el.dataset.site || sites.length === 1) return go(`#/wages?site=${el.dataset.site || sites[0].id}`);
      if (!sites.length) return toast('No sites are On Going');
      openSheet(`<div class="card list flat">${sites.map((p) => { const n = crewOn(p.id, TODAY).length; const marked = byP('attendance', p.id).some((a) => a.date === TODAY);
        return `<button class="li" data-go="#/wages?site=${p.id}"><span class="li-ic tone-purple">${icon('sites', 20)}</span><span class="li-main"><b>${esc(p.name)}</b><span>${n} ${n === 1 ? t('Worker') : t('Workers')} · ${esc(p.location)}</span></span>${n ? (marked ? `<span class="spill ok"><i></i>${t('Entered')}</span>` : `<span class="spill nm"><i></i>${t('Not entered')}</span>`) : ''}</button>`; }).join('')}</div>`, { title: `${t('Wages')} – ${t('Choose site')}` });
    },
    // Quick Actions → Add Workers: choose the site first, then the same pop-up as the site page
    'workers-pick': () => {
      const sites = activeProjects(); if (!sites.length) return toast('No sites are On Going');
      if (sites.length === 1) return addWorkersSheet(sites[0].id);
      openSheet(`<p class="small muted pool-sub">${t('Choose the site to add workers to.')}</p><div class="card list flat">${sites.map((p) => { const n = crewOn(p.id, TODAY).length;
        return `<button class="li" data-act="add-workers" data-site="${p.id}"><span class="li-ic tone-teal">${icon('sites', 20)}</span><span class="li-main"><b>${esc(p.name)}</b><span>${n} ${n === 1 ? t('Worker') : t('Workers')} · ${esc(p.location)}</span></span>${icon('chevron', 18, 'muted')}</button>`; }).join('')}</div>`, { title: `${t('Add Workers')} – ${t('Choose site')}` });
    },
    'funds-tab': (el) => { ui.fundsTabPid = el.dataset.pid; ui.fundsTab = el.dataset.v; render({ keepScroll: true }); },
    'wg-all': (el) => { ui.wgAll = el.dataset.pid; render({ keepScroll: true }); },
    'wg-date': (el) => { keepWages(); replaceTo(`#/wages?site=${fstate.pid}&date=${el.dataset.v}`); },
    'wg-every': (el) => { const b = [...el.closest('form').querySelectorAll('[name="ww"]')]; const v = !b.every((x) => x.checked); b.forEach((x) => { x.checked = v; }); wagesSummary(el); formError(el.closest('form'), ''); },
    'wages-del': (el) => { const p = db.payments.find((x) => x.id === el.dataset.id); openSheet(`<p>Delete the wages of ${inr(p.amount)} for ${esc(proj(p.pid).name)} on ${dFmt(p.date)}?</p><p class="muted small">${t('You can bring it back from Recent Activity.')}</p><div class="two"><button class="btn ghost" data-act="close-sheet">${t('Cancel')}</button><button class="btn danger" data-act="wages-del-yes" data-id="${p.id}">${t('Delete')}</button></div>`, { title: 'Delete wages' }); },
    'wages-del-yes': (el) => { const p = db.payments.find((x) => x.id === el.dataset.id); removeEntry('payments', p.id); ui.wgKeep = null; commit(`Wages deleted – ${proj(p.pid).name}, ${dFmt(p.date)}`); closeSheet(); toast('Wages deleted'); fstate.dirty = false; render({ force: true }); },

    'client-add': () => {
      openSheet(`<form class="form" data-sheet="client" novalidate>
        ${field(t('Client name') + ' *', inp('cname', 'text', '', 'required maxlength="80" autocomplete="off"'))}
        ${field(t('Client phone number') + ' *', inp('cphone', 'tel', '', 'inputmode="tel" autocomplete="off" required'))}
        ${field(t('Client address'), '<textarea name="caddr" rows="2" maxlength="300"></textarea>')}
        ${field(t('Additional client details'), '<textarea name="cnotes2" rows="2" maxlength="500"></textarea>')}
        <div class="form-err" role="alert"></div>
        <div class="form-actions"><button type="button" class="btn ghost" data-act="close-sheet">${t('Cancel')}</button><button type="submit" class="btn primary">${t('Save client')}</button></div></form>`, { title: t('Add Client'), cls: 'sheet-form' });
    },
    'add-workers': (el) => { keepWages(); addWorkersSheet(el.dataset.site); },
    'mat-add': (el) => {
      const f = el.closest('form'); const sid = f && f.sid && f.sid.value !== NO_SUP.id ? f.sid.value : ''; const grp = f && f.mgrp && f.mgrp.value ? f.mgrp.value : 'Other';
      const groups = MAT_GROUPS.map((g) => [g, t(g)]);
      openSheet(`<form class="form" data-sheet="mat" novalidate>
        ${field(t('Material name') + ' *', inp('mname', 'text', '', 'required maxlength="50" autocomplete="off"'))}
        <div class="two">${field(t('Unit') + ' *', sel('munit', MAT_UNITS.map((u) => [u, u]), 'Nos'))}${field(t('Rate') + ' (₹)', inp('mrate', 'number', '', 'min="0" step="any" inputmode="decimal"'))}</div>
        <div class="two">${field(t('Category'), sel('mgroup', groups, grp))}${field(t('Usual supplier'), sel('msup', [['', t('Not specified')]].concat(db.suppliers.filter((x) => x.id !== NO_SUP.id).map((x) => [x.id, x.name])), sid))}</div>
        <div class="form-err" role="alert"></div>
        <div class="form-actions"><button type="button" class="btn ghost" data-act="close-sheet">${t('Cancel')}</button><button type="submit" class="btn primary">${t('Add material')}</button></div></form>`, { title: t('Add new material'), cls: 'sheet-form' });
    },
    'cat-add': (el) => {
      const exp = !!(el && el.closest('form[data-form="expense"]'));
      openSheet(`<form class="form" data-sheet="cat" novalidate>
        ${field(t('Category name') + ' *', inp('catname', 'text', '', 'required maxlength="40" autocomplete="off"'), 'Added to the budget of every site and to the expense categories.')}
        <div class="form-err" role="alert"></div>
        <div class="form-actions"><button type="button" class="btn ghost" data-act="close-sheet">${t('Cancel')}</button><button type="submit" class="btn primary">${t('Add category')}</button></div></form>`, { title: exp ? t('Add new category') : t('Add budget category'), cls: 'sheet-form' });
    },
    'supplier-add': (el) => { saveDraft(el.closest('form')); go('#/new/supplier?return=1'); },
    'amt-auto': (el) => { fstate.amtManual = false; clearErrs(el.closest('form'), ['amount']); FORM_UPDATE.material(el.closest('form')); },
    'doc-draft-del': (el) => { fstate.docs.splice(+el.dataset.i, 1); refreshDocDraft(); },
    'doc-open': (el) => openViewer(el.dataset.id),
    'viewer-close': () => closeViewer(),
    'photo-open': (el) => openPhotos(sitePhotos(proj(el.dataset.pid)), +el.dataset.i),
    'photo-close': () => closePhotos(),
    'photo-step': (el) => stepPhoto(+el.dataset.v),
    'photo-zoom': (el) => zoomPhoto(+el.dataset.v),
    'bill-open': (el) => { const r = db.materialReceipts.find((x) => x.id === el.dataset.id); openPhotos([{ v: r.attachment, name: `${mat(r.items[0].mat).short} – ${t('Bill')}`, meta: dFmt(r.date) }]); },
    'pay-shot': (el) => { const p = db.payments.find((x) => x.id === el.dataset.id); openPhotos([{ v: p.attachment, name: p.kind === 'wages' ? t('GPay screenshot') : t('Bill'), meta: `${inr(p.amount)} · ${dFmt(p.date)}` }]); },
    'shot-view': (el) => openPhotos([{ v: el.closest('form').attachment.value, name: t('GPay screenshot'), meta: dFmt(fstate.date) }]),
    'shot-del': (el) => { el.closest('form').attachment.value = ''; wagesSummary(el); },
    'photo-del': (el) => openSheet(`<p>Delete this photo from ${esc(proj(getFile(el.dataset.id).pid).name)}?</p><p class="muted small">${t('You can bring it back from Recent Activity.')}</p><div class="two"><button class="btn ghost" data-act="close-sheet">${t('Cancel')}</button><button class="btn danger" data-act="photo-del-yes" data-id="${el.dataset.id}">${t('Delete')}</button></div>`, { title: 'Delete photo' }),
    'photo-del-yes': (el) => { const d = getFile(el.dataset.id); if (d) { delRec('files', d.id); commit(`Photo deleted – ${proj(d.pid).name}`); } closeSheet(); closePhotos(); toast('Photo deleted'); render({ keepScroll: true }); },
    'viewer-zoom': (el) => el.closest('.vw-body').classList.toggle('zoom'),
    'doc-dl': (el) => useFiles([getFile(el.dataset.id)], ([d]) => saveBlob(d.blob, docFile(d))),
    'doc-pdf': (el) => { const d = getFile(el.dataset.id); docsPdf([d], `${proj(d.pid).name} ${d.name}`); },
    'doc-print': (el) => docsPrint([getFile(el.dataset.id)]),
    'doc-share': (el) => useFiles([getFile(el.dataset.id)], async ([d]) => {
      const file = new File([d.blob], docFile(d), { type: d.mime });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: d.name }); } catch (e) { /* cancelled */ } } else { saveBlob(d.blob, docFile(d)); toast('Sharing is not available here, so the file was downloaded'); }
    }),
    'doc-del': (el) => { const d = getFile(el.dataset.id); openSheet(`<p>Delete <b>${esc(d.name)}</b> from ${esc(proj(d.pid).name)}?</p><p class="muted small">${t('You can bring it back from Recent Activity.')}</p><div class="two"><button class="btn ghost" data-act="close-sheet">${t('Cancel')}</button><button class="btn danger" data-act="doc-del-yes" data-id="${d.id}">${t('Delete')}</button></div>`, { title: 'Delete document' }); },
    'doc-del-yes': (el) => { const d = getFile(el.dataset.id); if (d) { delRec('files', d.id); commit(`Document deleted – ${d.name}`); } closeSheet(); closeViewer(); toast('Document deleted'); render({ keepScroll: true }); },
    'docs-pdf': (el) => { const p = proj(el.dataset.pid); docsPdf(siteFiles(p.id), `${p.name} documents`); },
    'docs-print': (el) => docsPrint(siteFiles(el.dataset.pid)),
    pin: (el) => pinKey(el.dataset.d),
    'pin-del': () => pinDel(),
    'pin-bio': async () => { if (pinBusy) return; pinBusy = true; const ok = await A.bioCheck(); pinBusy = false; if (ok && !unlocked()) unlock(); else if (!ok) authShow('', 'Not recognised. Use your PIN.'); },
    'bio-yes': async () => { if (await A.bioOn()) unlock(); else authShow('', 'Fingerprint could not be turned on. You can try again in Settings.'); },
    'bio-no': () => unlock(),
    'auth-step': (el) => authShow(el.dataset.v),
    'to-login': () => toLogin(),
    'pin-eye': (el) => { const x = el.parentElement.querySelector('input'); const open = x.type === 'password'; x.type = open ? 'text' : 'password'; el.classList.toggle('on', open); el.setAttribute('aria-pressed', open); pinBoxes(x); },
    lock: () => lockNow(),
    'toggle-bio': async (el) => { if (!el.checked) A.bioOff(); else if (!(await A.bioOn())) { el.checked = false; toast(t('Fingerprint could not be turned on.'), false); } },
    'change-pin': () => openSheet(`<form class="form" data-auth="pin" novalidate>${pinField('current', 'Current PIN', 'current-password')}${pinField('next', 'New PIN')}${pinField('again', 'New PIN again')}<button class="btn primary block" type="submit">${t('Save PIN')}</button></form>`, { title: t('Change PIN') }),
    'device-out': (el) => openSheet(`<p>${t('Log out this device?')} <b>${esc(el.dataset.name)}</b></p><p class="muted small">${t('Its records are removed the next time it is online.')}</p><div class="two"><button class="btn ghost" data-act="close-sheet">${t('Cancel')}</button><button class="btn danger" data-act="device-out-yes" data-id="${esc(el.dataset.id)}">${t('Log out')}</button></div>`),
    'device-out-yes': async (el) => { el.disabled = true; const r = await A.api('auth/devices', { id: el.dataset.id }); closeSheet(); if (route().name === 'devices') render({ force: true }); toast(t(r.ok ? 'Device logged out' : r.error), r.ok); },
    logout: () => openSheet(`<p><b>${t('Log out of this device?')}</b></p><p class="muted small">${t('Everything kept on this device is removed.')}</p>${S.queue.length ? `<p class="note bad">${icon('alert', 14)} ${t('Entries not on the server yet, which will be lost:')} <b>${S.queue.length}</b></p>` : ''}${S.unsent.length ? `<p class="note bad">${icon('alert', 14)} ${t('Photos and documents only on this device, which will be lost:')} <b>${S.unsent.length}</b></p>` : ''}<div class="two"><button class="btn ghost" data-act="close-sheet">${t('Cancel')}</button><button class="btn danger" data-act="logout-yes">${t('Log out')}</button></div>`),
    'logout-yes': async (el) => { el.disabled = true; const r = await A.api('auth/logout', {}); if (!r.ok && r.status !== 401) { closeSheet(); toast(t(r.error), false); return; } A.forget(); await emptyDevice(); toLogin(); },
    'site-tab': (el) => { const sc = app.querySelector('.scroll'); const top = sc ? sc.scrollTop : 0; replaceTo(el.dataset.v); requestAnimationFrame(() => { const s2 = app.querySelector('.scroll'); if (s2) s2.scrollTop = top; }); },
    'sites-tab': (el) => { ui.sitesTab = el.dataset.v; render({ keepScroll: true }); },
    'exp-filter': (el) => { ui.expFilter = el.dataset.v; ui.expLimit = 25; render({ keepScroll: true }); },
    'exp-more': () => { ui.expLimit += 25; render({ keepScroll: true }); },
    'mat-group': (el) => { ui.matGroup = el.dataset.v; ui.matLimit = 30; render({ keepScroll: true }); },
    'mat-more': () => { ui.matLimit += 30; render({ keepScroll: true }); },
    'mat-search': () => { ui.matSearch = !ui.matSearch; if (!ui.matSearch) ui.matQuery = ''; render({ keepScroll: true }); const i = document.querySelector('[data-bind="matQuery"]'); if (i) i.focus(); },
    'mat-top': (el) => { ui.matPick = ui.matPick === el.dataset.v ? '' : el.dataset.v; ui.matGroup = 'All'; ui.matLimit = 30; render({ keepScroll: true }); },
    'mr-detail': (el) => mrDetail(el.dataset.id),
    'fin-period': (el) => { ui.finPeriod = el.dataset.v; render({ keepScroll: true }); },
    'funds-site': (el) => { ui.fundsSite = el.dataset.v; ui.fundsPay = null; go('#/funds'); },
    'pick-alloc': (el) => { ui.fundsPay = el.dataset.id; render(); },
    'edit-alloc': (el) => editAllocation(el.dataset.id),
    'workers-site': (el) => { ui.workersSite = el.dataset.v; render({ keepScroll: true }); },
    'worker-tab': (el) => { ui.workerTab = el.dataset.v; render({ keepScroll: true }); },
    'report-tab': (el) => { ui.reportTab = el.dataset.v; render(); },
    'exp-period': (el) => { ui.expPeriod = el.dataset.v; render({ keepScroll: true }); },
    'rep-range': (el) => { ui.rp = el.dataset.v; ui.rFrom = ''; ui.rTo = ''; render({ keepScroll: true }); },
    'open-report': (el) => { ui.reportTab = el.dataset.tab; if (el.dataset.tab === 'pnl') ui.pnlSite = el.dataset.site; else ui.reportSite = el.dataset.site; go('#/reports'); },
    'act-more': () => { ui.actLimit += 40; render({ keepScroll: true }); },
    'site-menu': (el) => { const id = el.dataset.id; openSheet(`<div class="card list flat"><button class="li" data-go="#/edit/site/${id}"><span class="li-ic tone-blue">${icon('edit', 20)}</span><span class="li-main"><b>Edit site & budget</b></span></button>
      <button class="li" data-go="#/opening/${id}"><span class="li-ic tone-purple">${icon('clock', 20)}</span><span class="li-main"><b>${t('Opening figures')}</b><span>${t('For a site that was already running')}</span></span></button>
      <button class="li" data-act="export" data-r="site" data-site="${id}"><span class="li-ic tone-green">${icon('download', 20)}</span><span class="li-main"><b>Site financial report</b><span>${SHOW_EXCEL ? 'Excel or PDF' : 'PDF'}</span></span></button>
      <button class="li" data-act="export" data-r="pnl" data-site="${id}"><span class="li-ic tone-orange">${icon('trophy', 20)}</span><span class="li-main"><b>Profit & Loss statement</b><span>${SHOW_EXCEL ? 'Excel or PDF' : 'PDF'}</span></span></button></div>`, { title: proj(id).name }); },
    export: (el) => exportChooser(el.dataset.r, { site: el.dataset.site, id: el.dataset.id }),
    'export-x': (el) => exportXlsx(rangedDef(el.dataset.r, {})),
    'export-p': (el) => exportPdf(rangedDef(el.dataset.r, {})),
    'export-tab': () => { const tab = ui.reportTab; if (tab === 'site') exportChooser('site', { site: ui.reportSite, rng: 1 }); else if (tab === 'pnl') exportChooser('pnl', { site: ui.pnlSite, rng: 1 }); else exportChooser('expenses', { rng: 1 }); },
    'do-export': (el) => { const opt = { site: el.dataset.site, id: el.dataset.id }; const R = el.dataset.rng ? rangedDef(el.dataset.r, opt) : reportDef(el.dataset.r, opt); closeSheet(); if (el.dataset.f === 'x') exportXlsx(R); else exportPdf(R); },
    lang: (el) => { prefs.lang = el.dataset.v; savePrefs(); window.I18N.setLang(el.dataset.v); render({ keepScroll: true }); },
    'toggle-offline': (el) => { prefs.offline = el.checked; savePrefs(); toast(t(el.checked ? 'Working offline: new entries are kept on this device' : 'Back online')); render({ keepScroll: true }); scheduleSync(); },
    'file-drop': (el) => { const { id } = el.dataset; if (db.files.some((f) => f.id === id)) { delRec('files', id); commit('Photo removed'); } S.dropFile(id).then(() => render({ keepScroll: true })); },
    'bk-now': async (el) => { el.disabled = true; toast(t('Making a backup…')); const r = await A.api('backup', {}); if (r.ok) { toast(t('Backup made and checked')); S.sync(api, {}); } else toast(t(r.error), false); await loadBackups(); el.disabled = false; },
    'bk-get': async (el) => { el.disabled = true; const r = await raw(`backup/file?name=${encodeURIComponent(el.dataset.name)}`); el.disabled = false; if (r.ok) saveBlob(r.blob, el.dataset.name); else toast(t(r.error), false); },
    'export-all': () => { if (EMBEDDED) return toast('This preview cannot download files. Open the app from its own address.'); exportAll(); },
    'check-totals': async (el) => { el.disabled = true; try { await checkTotals(); } finally { el.disabled = false; } },
    'sync-now': () => { fails = 0; S.retryFiles().then(() => doSync({ retry: true })); render({ keepScroll: true }); },
    drop: (el) => { const c = S.queue.find((x) => x.id === el.dataset.id); if (!c) return; const n = S.needing(c.id).length - 1; openSheet(`<p>${t('Remove this entry from the device?')} <b>${esc(c.label)}</b></p>${n ? `<p class="note bad">${icon('alert', 14)} ${t('Later entries that need it are removed too:')} <b>${n}</b></p>` : ''}<div class="two"><button class="btn ghost" data-act="close-sheet">${t('Cancel')}</button><button class="btn danger" data-act="drop-yes" data-id="${c.id}">${t('Remove')}</button></div>`, { title: t('Not accepted') }); },
    'drop-yes': (el) => { closeSheet(); S.drop(el.dataset.id); },
    'act-tab': (el) => { ui.actTab = el.dataset.v; ui.actLimit = 40; render(); },
    'rc-detail': (el) => rcDetail(el.dataset.id),
    'entry-del': (el) => askDelete(el.dataset.kind, el.dataset.id),
    'entry-del-yes': (el) => { const { kind, id } = el.dataset; const [tb] = EDITS[kind]; const x = db[tb].find((y) => y.id === id); closeSheet(); if (!x) return; removeEntry(tb, id); commit(`${{ material: 'Material', receipt: 'Funds received', expense: 'Expense' }[kind] || 'Payment'} deleted – ${entryText(kind, x)}`); toast(t('Entry deleted')); if (route().name === 'payment') back(); else render({ keepScroll: true }); },
    'bring-back': (el) => { ops.push({ id: el.dataset.id, op: 'back' }); const was = S.log.find((e) => e.change === el.dataset.id); commit(`Brought back – ${was ? was.label.replace(/^.*? – /, '') : ''}`); toast(t('Entry brought back')); render({ keepScroll: true }); },
    'op-add': (el) => { const f = el.closest('form'); f.querySelector(`[data-rows="${el.dataset.k}"]`).insertAdjacentHTML('beforeend', openRow(el.dataset.k)); },
    'op-del': (el) => { const f = el.closest('form'); el.closest('.op-row').remove(); FORM_UPDATE.opening(f); },
    install: async () => { if (installEvt) { installEvt.prompt(); await installEvt.userChoice; installEvt = null; render({ keepScroll: true }); } else toast('Open your browser menu and choose “Install app” or “Add to Home screen”.'); },
    radio: (el) => { const f = el.closest('form'); clearErrs(f); const g = el.closest('[data-radio]'); g.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === el)); FORM_RADIO[f.dataset.form] && FORM_RADIO[f.dataset.form](f, el.dataset.v); },
    'auto-split': (el) => { const f = el.closest('form'); const b = +f.budget.value || 0; for (const ct of LIST.categories) f['b_' + ct.id].value = Math.round(b * ct.share); FORM_UPDATE.site(f); },
  };

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-go],[data-act]'); if (!el || !app.contains(el)) return;
    if (el.tagName === 'INPUT' && el.type === 'checkbox' && el.dataset.act) return; // handled on change
    if (el.dataset.go) {
      e.preventDefault(); closeSheet();
      openEntry(el.dataset.go); return;
    }
    const fn = ACT[el.dataset.act]; if (fn) { e.preventDefault(); fn(el, e); }
  });
  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.dataset.act && ACT[el.dataset.act]) return ACT[el.dataset.act](el, e);
    if (el.dataset.attach !== undefined) return handleAttach(el);
    if (el.dataset.wphoto !== undefined) return handleWorkerPhoto(el);
    if (el.dataset.actChange === 'wages-reload') { const f = el.closest('form'); if (f.date.value) { keepWages(); replaceTo(`#/wages?site=${f.pid.value}&date=${f.date.value}`); } return; }
    if (el.dataset.rdate) { // typing a From / To date switches Reports to a custom range
      const cur = repRange() || {}; let from = el.dataset.rdate === 'from' ? el.value : cur.from || ''; let to = el.dataset.rdate === 'to' ? el.value : cur.to || '';
      if (from && to && from > to) [from, to] = [to, from];
      ui.rp = 'custom'; ui.rFrom = from; ui.rTo = to; render({ keepScroll: true }); return;
    }
    if (el.dataset.docpick !== undefined) return handleDocPick(el);
    if (el.dataset.photopick !== undefined) return handlePhotoPick(el);
    if (el.dataset.bind && el.type !== 'search') { ui[el.dataset.bind] = el.value; if (el.dataset.bind === 'fundsSite') ui.fundsPay = null; if (el.dataset.bind === 'matSite') { ui.matPick = ''; ui.matLimit = 30; } render({ keepScroll: true }); return; }
    onFormInput(e);
  });
  document.addEventListener('input', (e) => {
    const el = e.target;
    if (el.dataset.bind && el.type === 'search') { ui[el.dataset.bind] = el.value; const pos = el.selectionStart; render({ keepScroll: true }); const n = document.querySelector(`[data-bind="${el.dataset.bind}"]`); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (_) { /* ignore */ } } return; }
    if (el.type !== 'checkbox' && el.tagName !== 'SELECT') onFormInput(e);
  });
  function onFormInput(e) {
    const el = e.target; const f = el.closest('form[data-form]'); if (!f) return;
    if (el.dataset.fund) {
      const st = fstate.funding;
      if (el.dataset.fund === 'person') { st.person = el.value; refreshFunding(false); }
      if (el.dataset.fund === 'paidby') st.paidBy = el.value;
      refreshFunding(false); return;
    }
    const up = FORM_UPDATE[f.dataset.form]; if (up) up(f, el);
  }
  document.addEventListener('submit', (e) => {
    const f = e.target; if (!f.dataset.form) return; e.preventDefault();
    const fn = FORM_SUBMIT[f.dataset.form]; if (!fn || f.dataset.sent) return; // a second tap on Save does not add it twice
    saving(f, fn);
  });
  function saving(f, fn) { try { fn(f); } catch (err) { ops = []; shots = []; if (!err.field) throw err; showErrs(f, { [f.elements[err.field] ? err.field : '_']: err.message }); } }
  for (const ev of ['input', 'change']) document.addEventListener(ev, (e) => { if (e.target.closest && e.target.closest('form[data-sheet="pool"]')) poolSummary(); });
  document.addEventListener('submit', (e) => { const f = e.target; if (!f.dataset.sheet) return; e.preventDefault(); saving(f, SHEET_SUBMIT[f.dataset.sheet]); });
  const SHEET_SUBMIT = {
    pool(f) {
      const pid = f.pid.value; const ids = [...f.querySelectorAll('[name="pw"]:checked')].map((x) => x.value);
      if (!ids.length) return formError(f, 'Select at least one worker to add to this site.', 'pw');
      const yday = addDays(TODAY, -1);
      for (const wid of ids) {
        for (const a of db.assignments.filter((x) => x.wid === wid && x.pid !== pid && x.from <= TODAY && (!x.to || x.to >= TODAY))) editRec('assignments', a.id, { to: a.from > yday ? a.from : yday });
        addRec('assignments', { id: newId('AS'), wid, pid, from: TODAY, to: null });
      }
      commit(`Workers added – ${proj(pid).name} (${ids.length})`); if (app.querySelector('form[data-form="wages"]')) keepWages(); closeSheet(); render({ keepScroll: true, force: true });
      toast(ids.length === 1 ? `${worker(ids[0]).name} added to ${proj(pid).name}` : `${ids.length} workers added to ${proj(pid).name}`);
    },
    client(f) {
      const e = need(f, ['cname', 'cphone']);
      const phone = normPhone(f.cphone.value); if (!phone && !e.cphone) e.cphone = PHONE_ERR;
      const name = f.cname.value.trim(); const ex = db.people.find((x) => x.name.trim().toLowerCase() === name.toLowerCase());
      if (ex && ex.role === 'Client') e.cname = 'This client already exists. Choose them from the list.';
      if (showErrs(f, e)) return;
      const info = { phone, address: f.caddr.value.trim(), notes: f.cnotes2.value.trim() };
      let c;
      if (ex) { editRec('people', ex.id, Object.fromEntries(Object.entries(info).filter(([, v]) => v))); commit(`Client details – ${ex.name}`); c = person(ex.id); } // a partner can also be a client
      else { c = addRec('people', { id: newId('C'), name, role: 'Client', ...info, place: f.caddr.value.split(',').slice(-2, -1)[0]?.trim() || '' }); commit(`New client – ${c.name}`); }
      closeSheet();
      const sf = document.querySelector('form[data-form="site"]');
      if (sf) {
        if (![...sf.client.options].some((o) => o.value === c.id)) sf.client.add(new Option(c.name, c.id)); sf.client.value = c.id; fstate.client = c.id;
        sf.cphone.value = c.phone; sf.caddress.value = c.address; sf.cnotes.value = c.notes; FORM_UPDATE.site(sf); clearErrs(sf, ['client', 'cphone']);
        sf.client.classList.add('flash'); setTimeout(() => sf.client.classList.remove('flash'), 1600);
      }
      toast(`${c.name} added and selected`);
    },
    mat(f) {
      const e = need(f, ['mname']);
      const name = f.mname.value.trim().replace(/\s+/g, ' '); const rate = Math.round((+f.mrate.value || 0) * 100) / 100;
      if (rate < 0) e.mrate = 'This cannot be below zero.';
      if (LIST.materials.some((m) => m.name.toLowerCase() === name.toLowerCase() || m.short.toLowerCase() === name.toLowerCase())) e.mname = 'This material already exists.';
      if (showErrs(f, e)) return;
      const m = addRec('materials', { id: newId('mx'), name, short: name, ml: name, group: f.mgroup.value, unit: f.munit.value, supplier: f.msup.value || null, rate, custom: true }); commit(`New material – ${name} (${m.unit})`); closeSheet();
      const mf = document.querySelector('form[data-form="material"]');
      if (mf) {
        mf.mgrp.value = m.group; FORM_UPDATE.material(mf, mf.mgrp); mf.mat.value = m.id; mf.mat.dispatchEvent(new Event('change', { bubbles: true }));
        mf.mat.classList.add('flash'); setTimeout(() => mf.mat.classList.remove('flash'), 1600);
      }
      toast(`“${name}” added and selected`);
    },
    cat(f) {
      const e = need(f, ['catname']);
      const name = f.catname.value.trim().replace(/\s+/g, ' ');
      if (LIST.categories.some((ct) => ct.en.toLowerCase() === name.toLowerCase() || ct.ml === name)) e.catname = 'This category already exists.';
      if (showErrs(f, e)) return;
      const ct = addRec('categories', { id: newId('cx'), en: name, ml: name, share: 0, color: CAT_COLORS[LIST.categories.length % CAT_COLORS.length], custom: true }); commit(`New budget category – ${name}`); closeSheet();
      const sf = document.querySelector('form[data-form="site"]'); const list = sf && sf.querySelector('[data-catlist]');
      const ef = document.querySelector('form[data-form="expense"]');
      if (ef) { // Add Expense: put it before the Materials / Labour entries and select it
        const o = new Option(name, ct.id); const before = [...ef.cat.options].find((x) => x.value === 'materials');
        ef.cat.add(o, before || null); ef.cat.value = ct.id; ef.cat.dispatchEvent(new Event('change', { bubbles: true }));
        ef.cat.classList.add('flash'); setTimeout(() => ef.cat.classList.remove('flash'), 1600);
        return toast(`“${name}” added and selected`);
      }
      if (list) {
        list.insertAdjacentHTML('beforeend', catField(ct, null)); const inp2 = sf['b_' + ct.id];
        const more = sf.querySelector('.bud-fs'); if (more) more.open = true;
        inp2.closest('.field').classList.add('flash'); inp2.scrollIntoView({ block: 'center' }); FORM_UPDATE.site(sf);
      } else render({ keepScroll: true });
      toast(`“${name}” added to budget categories`);
    },
  };
  // ---------- project documents ----------
  const fileView = (f) => f && { ...f, kind: f.kind === 'photo' ? 'photo' : f.doc || 'other', thumb: S.pictures.get(f.id) || '' };
  const siteFiles = (pid) => db.files.filter((f) => f.pid === pid && f.kind === 'document').map(fileView);
  const siteShots = (pid) => db.files.filter((f) => f.pid === pid && f.kind === 'photo').map(fileView);
  const getFile = (id) => fileView(db.files.find((f) => f.id === id));
  // adds the files of a site to the change being made
  const addSiteFile = (pid, d) => addFile(d.kind === 'photo' ? 'photo' : 'document', pid, { doc: d.kind === 'photo' ? undefined : d.kind, name: (d.name || 'Document').trim() || 'Document', mime: d.res.mime, blob: d.res.blob, w: d.res.w, h: d.res.h, thumb: d.res.thumb });
  // the files with their content, fetched if they are not on this device
  async function withContent(docs) { const out = []; if (docs.some((d) => !['here', 'waiting'].includes(S.fileState(d.id)))) toast(t('Getting the file…')); for (const d of docs) out.push({ ...d, blob: await S.file(d.id, raw) }); return out; }
  const useFiles = (docs, fn) => withContent(docs).then(fn).catch((e) => toast(t(e.message), false));
  const baseName = (n) => n.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_-]+/g, ' ').trim();
  function defaultDocName(kind, file, existing) {
    if (/pdf$/i.test(file.type) || /\.pdf$/i.test(file.name)) return baseName(file.name) || 'Document';
    const camera = /^(image|img|photo|pxl|dsc|scan|whatsapp|screenshot)[\s_\-.\d]/i.test(file.name) || /^\d/.test(file.name) || file.name.length > 50;
    if (!camera) return baseName(file.name);
    const n = existing.filter((x) => x.kind === kind).length + 1;
    return `${t((DOC_KINDS.find((x) => x[0] === kind) || DOC_KINDS[5])[1])} – page ${n}`;
  }
  async function handleDocPick(input) {
    const files = [...(input.files || [])]; input.value = ''; if (!files.length) return;
    if (input.dataset.docpick === 'form') {
      const list = fstate.docs || (fstate.docs = []);
      const kind = list.length ? list[list.length - 1].kind : 'contract';
      const items = files.map((file) => { const it = { name: defaultDocName(kind, file, list), kind, file }; list.push(it); return it; });
      refreshDocDraft();
      for (const it of items) {
        try { it.res = await DOCS.compress(it.file); } catch (e) { it.err = e.message === 'unreadable' ? 'This file could not be read. Use a JPG, PNG or PDF.' : e.message; }
        delete it.file; if (fstate.docs === list) refreshDocDraft();
      }
      return;
    }
    const pid = input.dataset.pid; const p = proj(pid); const existing = siteFiles(pid).slice(); const saved = [];
    toast(files.length > 1 ? `Compressing ${files.length} files…` : 'Compressing…');
    let before = 0; let after = 0;
    for (const file of files) {
      const kind = existing.some((d) => d.kind === 'contract') ? 'other' : 'contract';
      try {
        const res = await DOCS.compress(file);
        const rec = { name: defaultDocName(kind, file, existing), kind, res }; existing.push(rec); saved.push(rec); before += res.origSize; after += res.size;
      } catch (e) { toast(e.message === 'unreadable' ? `${file.name}: could not be read` : e.message); }
    }
    if (!saved.length) return;
    saved.forEach((d) => addSiteFile(pid, d)); commit(`Documents – ${p.name} (${saved.length})`); try { await lastSave; } catch (e) { return; }
    toast(`${saved.length} ${saved.length === 1 ? 'document' : 'documents'} saved · ${DOCS.kb(after)}${before > after ? ` (was ${DOCS.kb(before)})` : ''}`);
    render({ keepScroll: true });
  }
  const waitTag = (d) => { const st = S.fileState(d.id); return st === 'waiting' ? `<span class="act-pend" title="${t('Waiting to upload')}">${icon('cloudOff', 11)}</span> ` : st === 'other' ? `<span class="act-pend" title="${t('Not uploaded yet from the other device')}">${icon('clock', 11)}</span> ` : ''; };
  const upNote = (docs) => { const n = docs.filter((d) => S.fileState(d.id) === 'waiting').length; return n ? `<p class="hint">${icon('cloudOff', 12)} ${t('Waiting to upload')}: ${n}</p>` : ''; };
  function siteDocs(p) {
    const docs = siteFiles(p.id);
    const head = `<div class="card docs-head">${sectionHead(t('Documents'), docs.length ? `<span class="muted small">${docs.length} · ${DOCS.kb(sum(docs, (d) => d.size))}</span>` : '')}
      ${docPickers('site', p.id)}
      ${docs.some((d) => d.mime === 'image/jpeg') ? `<div class="two"><button class="btn ghost" data-act="docs-pdf" data-pid="${p.id}">${icon('download', 18)} ${t('All as PDF')}</button><button class="btn ghost" data-act="docs-print" data-pid="${p.id}">${icon('printer', 18)} ${t('Print all')}</button></div>` : ''}${upNote(docs)}</div>`;
    if (!docs.length) return head + `<div class="card">${empty(t('No documents yet. Add photos of the signed contract, approved plans or permits.'), 'file')}</div>`;
    const order = DOC_KINDS.map(([k]) => k);
    return head + `<div class="card list">${docs.slice().sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).map((d) => { const pdf = d.mime === 'application/pdf';
      return `<button class="li act doc-row" data-act="doc-open" data-id="${d.id}"><span class="li-ic ${pdf ? 'tone-red' : 'tone-blue'}">${icon(pdf ? 'file' : 'image', 15)}</span>
        <span class="li-main"><b>${esc(d.name)}</b><span>${docKind(d.kind)} · ${pdf ? 'PDF' : 'JPG'} · ${DOCS.kb(d.size)}</span></span><span class="li-amt"><small>${waitTag(d)}${dShort(d.date)}</small></span></button>`; }).join('')}</div>`;
  }
  // ---------- site photo gallery ----------
  const PHOTO_SIZE = { edge: 1600, min: 1280, target: 300 * 1024 };
  const sitePhotos = (p) => siteShots(p.id).slice().reverse().map((d) => ({ id: d.id, thumb: d.thumb, w: d.w, h: d.h, name: d.name, meta: `${dFmt(d.date)} · ${DOCS.kb(d.size)}` }));
  function siteGallery(p) {
    const ph = sitePhotos(p);
    return `<div class="card gal-card">${sectionHead(`${t('Photo Gallery')} <span class="muted small">${ph.length}</span>`, `<span class="gal-add"><label class="mini-btn">${icon('camera', 14)} ${t('Camera')}<input type="file" accept="image/*" capture="environment" data-photopick="${p.id}"></label><label class="mini-btn">${icon('image', 14)} ${t('Upload')}<input type="file" accept="image/*" multiple data-photopick="${p.id}"></label></span>`)}
      ${ph.length ? `<div class="gal">${ph.map((x, i) => { const ar = Math.max(0.5, Math.min(2.4, (x.w || 4) / (x.h || 3))); return `<button style="flex:${ar.toFixed(3)} 1 ${Math.round(ar * 100)}px" data-act="photo-open" data-pid="${p.id}" data-i="${i}" aria-label="${t('Open photo')} ${i + 1}"><img src="${x.thumb || NO_PIC}" alt="${esc(x.name)}" loading="lazy">${waitTag(x)}</button>`; }).join('')}<i></i></div>` : `<p class="muted small gal-none">${t('No photos yet. Take a photo or upload from your phone.')}</p>`}${upNote(ph)}</div>`;
  }
  async function handlePhotoPick(input) {
    const files = [...(input.files || [])]; input.value = ''; if (!files.length) return;
    const p = proj(input.dataset.photopick); let before = 0; let after = 0; let n = 0; const bad = []; const got = [];
    toast(files.length > 1 ? `Compressing ${files.length} photos…` : t('Compressing…'));
    for (const file of files) {
      try {
        if (/pdf/i.test(file.type)) throw new Error('unreadable');
        const res = await DOCS.compress(file, PHOTO_SIZE); got.push({ name: 'Site photo', kind: 'photo', res }); n++; before += res.origSize; after += res.size;
      } catch (e) { bad.push(e.message === 'unreadable' ? `${file.name}: could not be read` : e.message); }
    }
    if (n) { got.forEach((d) => addSiteFile(p.id, d)); commit(`Photos – ${p.name} (${n})`); try { await lastSave; } catch (e) { return; } render({ keepScroll: true }); }
    if (bad.length) return toast(`${n ? `${n} saved. ` : ''}${bad[0]}`, false);
    toast(`${n} ${n === 1 ? 'photo' : 'photos'} saved · ${DOCS.kb(after)}${before > after ? ` (was ${DOCS.kb(before)})` : ''}`);
  }
  // full-screen viewer: swipe or arrows to move, pinch / double tap / wheel / buttons to zoom, drag to pan
  let pv = null;
  function openPhotos(items, i = 0) {
    closeViewer(); closeSheet(); if (!items.length) return;
    const el = document.createElement('div'); el.id = 'viewer'; el.className = 'viewer pv'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', t('Photo Gallery'));
    el.innerHTML = `<div class="vw-bar"><button class="icon-btn glass" data-act="photo-close" aria-label="Close">${icon('x')}</button><div class="vw-t"><b></b><small></small></div><button class="icon-btn glass" data-act="photo-zoom" data-v="0.67" aria-label="Zoom out">−</button><button class="icon-btn glass" data-act="photo-zoom" data-v="1.5" aria-label="Zoom in">+</button></div>
      <div class="pv-stage"><img alt="" draggable="false"></div>
      <button class="pv-nav prev" data-act="photo-step" data-v="-1" aria-label="Previous photo">${icon('back', 20)}</button><button class="pv-nav next" data-act="photo-step" data-v="1" aria-label="Next photo">${icon('back', 20)}</button><div class="vw-actions"></div>`;
    app.appendChild(el); history.pushState({ photo: 1 }, ''); // the phone's Back button closes the photo
    pv = { items, i, el, img: el.querySelector('img'), stage: el.querySelector('.pv-stage'), s: 1, x: 0, y: 0 };
    photoGestures(pv); showPhoto();
  }
  function showPhoto() {
    const it = pv.items[pv.i]; const n = pv.items.length; const fid = it.id || fileId(it.v);
    pv.img.src = fid ? S.pictures.get(fid) || NO_PIC : it.v; pv.img.classList.toggle('loading', !!fid);
    if (fid) { const v = pv; const here = () => pv === v && v.items[v.i] === it; fileUrl(fid).then((u) => { if (here()) { v.img.src = u; v.img.classList.remove('loading'); } }, (e) => { if (here()) { v.img.classList.remove('loading'); toast(t(e.message), false); } }); }
    pv.img.alt = it.name; pv.s = 1; pv.x = pv.y = 0; placePhoto();
    pv.el.querySelector('.vw-t b').textContent = it.name; pv.el.querySelector('.vw-t small').textContent = [n > 1 ? `${pv.i + 1} / ${n}` : '', it.meta].filter(Boolean).join(' · ');
    pv.el.querySelector('.prev').hidden = pv.i === 0; pv.el.querySelector('.next').hidden = pv.i === n - 1;
    pv.el.querySelector('.vw-actions').innerHTML = it.id ? `<button data-act="doc-dl" data-id="${it.id}">${icon('download', 18)}<span>${t('Download')}</span></button><button data-act="doc-share" data-id="${it.id}">${icon('share', 18)}<span>${t('Share')}</span></button><button data-act="photo-del" data-id="${it.id}" class="danger">${icon('trash', 18)}<span>${t('Delete')}</span></button>` : '';
  }
  function placePhoto() {
    const w = pv.stage.clientWidth; const h = pv.stage.clientHeight; const mx = Math.max(0, (pv.img.offsetWidth * pv.s - w) / 2); const my = Math.max(0, (pv.img.offsetHeight * pv.s - h) / 2);
    pv.x = Math.max(-mx, Math.min(mx, pv.x)); pv.y = Math.max(-my, Math.min(my, pv.y)); pv.img.style.transform = `translate(${pv.x}px, ${pv.y}px) scale(${pv.s})`; pv.stage.classList.toggle('zoomed', pv.s > 1);
  }
  function zoomPhoto(k, cx, cy) { // keep the point under the finger in place
    const r = pv.stage.getBoundingClientRect(); const px = (cx ?? r.left + r.width / 2) - r.left - r.width / 2; const py = (cy ?? r.top + r.height / 2) - r.top - r.height / 2;
    const s = Math.max(1, Math.min(5, pv.s * k)); const f = s / pv.s; pv.x = px - (px - pv.x) * f; pv.y = py - (py - pv.y) * f; pv.s = s; placePhoto();
  }
  function stepPhoto(d) { const i = pv.i + d; if (i < 0 || i >= pv.items.length) return; pv.i = i; showPhoto(); }
  function photoGestures(v) {
    const pts = new Map(); let start = null; let moved = false; let pinched = false; let tap = 0; const st = v.stage;
    const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; };
    st.addEventListener('pointerdown', (e) => { try { st.setPointerCapture(e.pointerId); } catch (_) { /* pointer already gone */ } if (!pts.size) { moved = pinched = false; start = { x: e.clientX, y: e.clientY }; } pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2) pinched = true; });
    st.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId); if (!p) return; const was = pts.size === 2 ? two() : null; const dx = e.clientX - p.x; const dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (was) { const now = two(); v.x += now.cx - was.cx; v.y += now.cy - was.cy; zoomPhoto(now.d / was.d, now.cx, now.cy); return; }
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) moved = true;
      if (v.s > 1) { v.x += dx; v.y += dy; placePhoto(); } else if (!pinched) v.img.style.transform = `translateX(${e.clientX - start.x}px)`;
    });
    const end = (e) => {
      if (!pts.delete(e.pointerId) || pts.size) return; const dx = e.clientX - start.x;
      if (v.s === 1 && moved && !pinched && e.type === 'pointerup' && Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(e.clientY - start.y)) { const i = v.i; stepPhoto(dx < 0 ? 1 : -1); if (v.i !== i) return; }
      placePhoto(); if (moved || pinched) return;
      if (e.timeStamp - tap < 320) { tap = 0; zoomPhoto(v.s > 1 ? 0.01 : 2.5, e.clientX, e.clientY); } else tap = e.timeStamp;
    };
    st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
    st.addEventListener('wheel', (e) => { e.preventDefault(); zoomPhoto(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX, e.clientY); }, { passive: false });
  }
  const closePhotos = () => { if (pv) { closeViewer(); history.back(); } };
  window.addEventListener('popstate', () => { if (pv) closeViewer(); });
  document.addEventListener('keydown', (e) => { if (!pv || document.getElementById('sheet')) return; if (e.key === 'Escape') closePhotos(); else if (e.key === 'ArrowRight') stepPhoto(1); else if (e.key === 'ArrowLeft') stepPhoto(-1); });
  const fileSlug = (s) => String(s).replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_').slice(0, 60) || 'document';
  function saveBlob(blob, name) {
    if (EMBEDDED) { toast('This preview cannot download files. Open the app from its own address.'); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }
  const docFile = (d) => `${fileSlug(proj(d.pid) ? proj(d.pid).name : 'Site')}-${fileSlug(d.name)}.${d.mime === 'application/pdf' ? 'pdf' : 'jpg'}`;
  async function docsPdf(list, title) {
    try { const docs = await withContent(list.filter((d) => d.mime === 'image/jpeg')); const blob = await DOCS.toPdf(docs, title); saveBlob(blob, fileSlug(title) + '.pdf'); toast(`PDF ready · ${DOCS.kb(blob.size)}`); } catch (e) { toast(t(e.message), false); }
  }
  async function docsPrint(docs) {
    let imgs = docs.filter((d) => d.mime === 'image/jpeg'); if (!imgs.length) return toast('No photos to print');
    if (EMBEDDED) return toast('This preview cannot open the print dialog.');
    try { imgs = await withContent(imgs); } catch (e) { return toast(t(e.message), false); }
    const urls = imgs.map((d) => URL.createObjectURL(d.blob));
    const root = document.getElementById('print-root');
    root.innerHTML = urls.map((u, i) => `<div class="pr-doc"><img src="${u}" alt="${esc(imgs[i].name)}"></div>`).join('');
    await Promise.all([...root.querySelectorAll('img')].map((im) => (im.decode ? im.decode().catch(() => {}) : null)));
    window.print(); setTimeout(() => urls.forEach((u) => URL.revokeObjectURL(u)), 60000);
  }
  function closeViewer() { pv = null; const v = document.getElementById('viewer'); if (v) v.remove(); }
  function openViewer(id) {
    const d = getFile(id); if (!d) return; closeViewer(); closeSheet();
    const isImg = d.mime === 'image/jpeg';
    const el = document.createElement('div'); el.id = 'viewer'; el.className = 'viewer'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', d.name);
    el.innerHTML = `<div class="vw-bar"><button class="icon-btn glass" data-act="viewer-close" aria-label="Close">${icon('back')}</button><div class="vw-t"><b>${esc(d.name)}</b><small>${docKind(d.kind)} · ${dFmt(d.date)} · ${DOCS.kb(d.size)}${d.w ? ` · ${d.w}×${d.h}` : ''}</small></div></div>
      <div class="vw-body">${isImg ? `<img class="loading" src="${d.thumb || NO_PIC}" alt="${esc(d.name)}" data-act="viewer-zoom" title="Tap to zoom">` : `<div class="vw-pdf">${icon('file', 56)}<p>${esc(d.name)}.pdf</p><a class="btn primary" target="_blank" rel="noopener" data-pdf hidden>${t('Open PDF')}</a><span class="vw-wait">${t('Getting the file…')}</span></div>`}</div>
      <div class="vw-actions">
        <button data-act="doc-dl" data-id="${d.id}">${icon('download', 20)}<span>${isImg ? 'JPG' : 'PDF'}</span></button>
        ${isImg ? `<button data-act="doc-pdf" data-id="${d.id}">${icon('file', 20)}<span>PDF</span></button>` : ''}
        <button data-act="doc-share" data-id="${d.id}">${icon('share', 20)}<span>${t('Share')}</span></button>
        ${isImg ? `<button data-act="doc-print" data-id="${d.id}">${icon('printer', 20)}<span>${t('Print')}</span></button>` : ''}
        <button data-act="doc-del" data-id="${d.id}" class="danger">${icon('trash', 20)}<span>${t('Delete')}</span></button></div>`;
    app.appendChild(el);
    fileUrl(id).then((u) => { const im = el.querySelector('.vw-body > img'); if (im) { im.src = u; im.classList.remove('loading'); } const a = el.querySelector('[data-pdf]'); if (a) { a.href = u; a.hidden = false; el.querySelector('.vw-wait').remove(); } },
      (e) => { const w = el.querySelector('.vw-wait'); if (w) w.textContent = t(e.message); else { el.querySelector('.vw-body > img').classList.remove('loading'); toast(t(e.message), false); } });
  }
  // worker photo: centre-cropped square, 192 px JPEG (about 10 KB), so it can live with the worker record
  function handleWorkerPhoto(input) {
    const file = input.files && input.files[0]; if (!file) return;
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => {
      const side = Math.min(img.width, img.height); const N = 192; const c = document.createElement('canvas'); c.width = N; c.height = N;
      c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, N, N);
      const data = c.toDataURL('image/jpeg', 0.72); URL.revokeObjectURL(url); taken.set(data, { blob: dataBlob(data), w: N, h: N, thumb: data });
      const wid = input.dataset.wphoto;
      if (wid) { editRec('workers', wid, { photo: data }); commit(`Photo updated – ${worker(wid).name}`); render({ keepScroll: true }); toast('Photo saved'); return; }
      const f = input.closest('form'); f.photo.value = data; const pv = f.querySelector('.wp-prev'); pv.src = data; pv.hidden = false;
      f.querySelector('.wp-attach span').textContent = 'Photo added · tap to change';
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast('Could not read that image'); };
    img.src = url;
  }
  const dataBlob = (d) => new Blob([Uint8Array.from(atob(d.split(',')[1]), (ch) => ch.charCodeAt(0))], { type: 'image/jpeg' });
  function handleAttach(input) {
    const file = input.files && input.files[0]; if (!file) return;
    const f = input.closest('form'); const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 1280; const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); const data = c.toDataURL('image/jpeg', 0.7); taken.set(data, { blob: dataBlob(data), w: c.width, h: c.height, thumb: DOCS.small(c, c.width, c.height) });
      f.attachment.value = data; const pv = f.querySelector('.att-prev'); showShot(pv, data); pv.hidden = false; URL.revokeObjectURL(url);
      if (f.dataset.form === 'wages') wagesSummary(input);
      const nm = f.querySelector('.att-prev'); nm.scrollIntoView({ block: 'nearest' });
      toast(`Photo attached (${Math.round((data.length * 0.75) / 1024)} KB after compression)`);
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast('Could not read that image', false); };
    img.src = url; input.value = '';
  }

  // ================= render =================
  let lastRoute = ''; var firstLoad = false;
  function render({ keepScroll = false, force = false } = {}) {
    const r = route(); if (dayNow() !== TODAY) { TODAY = dayNow(); memo.clear(); }
    if (lockEl()) return; // drawn again after unlocking
    if (!unlocked() && !['splash', 'login', 'reset'].includes(r.name)) { replaceTo('#/splash'); return; }
    if (unlocked() && r.name === 'login') { replaceTo('#/home'); return; }
    const key = location.hash;
    if (keepScroll && !force && key === lastRoute && ['login', 'reset'].includes(r.name)) return; // keep what is being typed
    if (keepScroll && !force && key === lastRoute && ['new', 'edit', 'opening', 'wages', 'attendance'].includes(r.name) && app.querySelector('form[data-form]')) { refreshSyncChip(); return; }
    const sc = app.querySelector('.scroll'); const prevTop = sc ? sc.scrollTop : 0;
    let v; const needsSite = ['funds', 'reports', 'finance', 'wages', 'attendance'].includes(r.name) || (r.name === 'new' && ['material', 'expense', 'receipt', 'supplier-payment', 'worker-payment'].includes(r.parts[1]));
    firstLoad = !S.meta.ready && unlocked() && !['login', 'reset', 'settings', 'devices'].includes(r.name);
    if (firstLoad) v = vLoading();
    else if (needsSite && !db.projects.length) v = vNeed(t({ funds: 'Fund Utilization', reports: 'Reports', finance: 'Financial Overview', new: 'New entry' }[r.name] || 'Wages'), 'No sites yet. Add your first site to begin.', '#/new/site', 'Add Site', 'sites');
    else switch (r.name) {
      case 'splash': v = vSplash(); break;
      case 'login': v = vLogin(); break;
      case 'reset': v = vReset(r.q.token); break;
      case 'devices': v = vDevices(); break;
      case 'home': v = vHome(); break;
      case 'sites': v = vSites(); break;
      case 'site': v = vSite(r.parts[1], r.parts[2]); break;
      case 'materials': v = vMaterials(); break;
      case 'finance': v = vFinance(); break;
      case 'funds': if (r.q.site) ui.fundsSite = r.q.site; v = vFunds(); break;
      case 'payment': v = vPayment(r.parts[1]); break;
      case 'workers': v = vWorkers(); break;
      case 'worker': v = vWorker(r.parts[1]); break;
      case 'wages': case 'attendance': v = fWages(r.q); break;
      case 'suppliers': v = vSuppliers(); break;
      case 'supplier': v = vSupplier(r.parts[1]); break;
      case 'people': v = vPeople(); break;
      case 'person': v = vPerson(r.parts[1]); break;
      case 'reports': v = vReports(); break;
      case 'more': v = vMore(); break;
      case 'settings': v = vSettings(); break;
      case 'backup': v = vBackup(); break;
      case 'notifications': v = vNotifications(); break;
      case 'activity': v = vActivity(); break;
      case 'credits': v = vCredits(); break;
      case 'edit': v = r.parts[1] === 'site' ? (proj(r.parts[2]) ? fSite(r.q, r.parts[2]) : vNotFound()) : vEdit(r.parts[1], r.parts[2]); break;
      case 'opening': v = fOpening(r.parts[1]); break;
      case 'new': v = ({ material: fMaterial, expense: fExpense, receipt: fReceipt, 'supplier-payment': fSupplierPay, 'worker-payment': fWorkerPay, site: fSite, worker: fWorker, supplier: fSupplier, person: fPerson }[r.parts[1]] || vNotFound)(r.q); break;
      default: v = vNotFound();
    }
    const over = keepScroll && key === lastRoute ? ['viewer', 'sheet', 'np'].map((id) => document.getElementById(id)).filter(Boolean) : [];
    app.innerHTML = `<div class="screen ${r.name}${key !== lastRoute ? ' enter' : ''}">${statusBar()}<div class="scroll">${v.html}</div>${v.nav ? bottomNav(v.nav) : ''}</div>`;
    over.forEach((x) => app.appendChild(x)); fillPictures(app);
    const sc2 = app.querySelector('.scroll');
    if (keepScroll && key === lastRoute) sc2.scrollTop = prevTop;
    const tabOn = app.querySelector('.tabs .on'); if (tabOn) tabOn.parentElement.scrollLeft = tabOn.offsetLeft - (tabOn.parentElement.clientWidth - tabOn.offsetWidth) / 2; // keep the open tab in view
    lastRoute = location.hash; const form = app.querySelector('form[data-form]');
    if (form && ['new', 'edit', 'opening'].includes(r.name)) { const back = restoreDraft(form, key); if (!back && r.name === 'edit' && EDITS[r.parts[1]]) fillEdit(form, r.parts[1], r.parts[2]); if (!back && FORM_UPDATE[form.dataset.form]) FORM_UPDATE[form.dataset.form](form); }
    if (r.name === 'attendance' || r.name === 'wages') wagesSummary();
  }
  window.addEventListener('hashchange', () => {
    if (goingBack) depth = Math.max(0, depth - 1); else if (!replacing) depth++;
    goingBack = false; replacing = false; closeSheet(); closeViewer(); closeBell();
    if (!/^#\/(wages|new\/worker)/.test(location.hash)) ui.wgKeep = null;
    if (!/^#\/site\/[^/]+\/funds/.test(location.hash)) ui.fundsTab = null; // Funds opens on Client Income; loans show only when tapped
    if (!/materials|^#\/new\/(material|supplier)/.test(location.hash)) Object.assign(ui, { matGroup: 'All', matPick: '', matQuery: '', matSearch: false, matLimit: 30 });
    render();
  });

  // ================= boot =================
  // iPhones zoom the page when a field with small text is tapped; this stops that (pinch zoom still works on iOS)
  if (/iP(hone|ad|od)/.test(navigator.userAgent)) document.querySelector('meta[name="viewport"]').content += ', maximum-scale=1';
  try { localStorage.removeItem('cf-proto-v1'); } catch (e) { /* the prototype's store, no longer used */ }
  window.I18N.setLang(prefs.lang || 'en');
  buildDb();
  const away = +sessionStorage.getItem('cf-away'); // reopened by the phone after a long time in the background
  if (!A.account() || (away && Date.now() - away > LOCK_AFTER)) sessionStorage.removeItem('cf-unlocked');
  sessionStorage.removeItem('cf-away');
  A.bioSupported().then((ok) => { canBio = ok; if (ok && !unlocked() && !pin && authStepNow() === 'pin' && (route().name === 'login' || lockEl())) authShow(); else if (ok && route().name === 'settings') render({ keepScroll: true }); });
  A.check(); window.addEventListener('online', () => A.check()); setInterval(() => A.check(), LOCK_AFTER);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { sessionStorage.setItem('cf-away', Date.now()); return; }
    const since = +sessionStorage.getItem('cf-away'); sessionStorage.removeItem('cf-away');
    if (unlocked() && since && Date.now() - since > LOCK_AFTER) lockNow(); A.check(); if (dayNow() !== TODAY) render({ keepScroll: true }); doSync();
  });
  window.addEventListener('storage', (e) => { if (e.key === 'cf-auth' && !e.newValue) location.reload(); }); // logged out in another tab
  if (!location.hash) { replacing = true; location.replace('#/splash'); }
  render();
  S.start().then(() => { buildDb(); render(); doSync(); }, () => toast(t('This browser cannot keep records. Open the app in Chrome, Edge or Safari, not in a private window.'), false));
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    // keep phones on the latest version: check for an update on open and whenever the app comes back to the screen,
    // then switch over (straight away on ordinary screens; with a tap when a form or sheet is open, so nothing typed is lost)
    const hadController = !!navigator.serviceWorker.controller; let reloading = false;
    const busy = () => /^#\/(new\/|edit\/|opening\/|wages|attendance)/.test(location.hash) || !!document.getElementById('sheet');
    const applyUpdate = () => { if (!reloading) { reloading = true; location.reload(); } };
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return;
      if (!busy()) return applyUpdate();
      const bar = document.createElement('button'); bar.className = 'update-bar'; bar.type = 'button';
      bar.innerHTML = `${icon('refresh', 16)} A new version is ready · <b>Tap to update</b>`; bar.onclick = applyUpdate;
      (document.querySelector('.phone') || document.body).appendChild(bar);
    });
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').then((reg) => {
      const check = () => reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
      window.addEventListener('online', check); setInterval(check, 30 * 60 * 1000);
    }).catch(() => { /* not available in this context */ }));
  }
  // ---------- dropdown picker ----------
  // Phones draw their own large list for <select>, which the app cannot style. Tapping a dropdown opens this
  // smaller-text list instead. The <select> stays in the form (keyboard, values and change events work as before).
  let picker = null;
  function selectAt(x, y) {
    const top = document.elementFromPoint(x, y); if (!top || (picker && picker.contains(top))) return null;
    return [...document.querySelectorAll('select')].find((s) => {
      if (s.disabled || !s.offsetParent) return false; const r = s.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom && top.contains(s);
    }) || null;
  }
  function closePicker(back) {
    if (!picker) return; const s = picker._select; picker.classList.remove('open');
    const el = picker; picker = null; setTimeout(() => el.remove(), 180); if (back && s) s.focus({ preventScroll: true });
  }
  function openPicker(s) {
    closePicker();
    const lbl = (s.closest('.field') && s.closest('.field').querySelector('.lbl')) || null;
    const title = (lbl ? lbl.textContent : s.getAttribute('aria-label') || '').replace(/\*/g, '').trim();
    const opts = [...s.options];
    const wrap = document.createElement('div'); wrap.className = 'picker'; wrap._select = s;
    wrap.innerHTML = `<div class="pk-bd" data-pk="close"></div><div class="pk-panel" role="dialog" aria-modal="true" aria-label="${esc(title || 'Choose')}">
      <div class="pk-head"><b>${esc(title || 'Choose')}</b><button type="button" class="pk-x" data-pk="close" aria-label="Close">${icon('x', 18)}</button></div>
      ${opts.length > 8 ? `<div class="pk-search">${icon('search', 16)}<input type="search" aria-label="Search the list"></div>` : ''}
      <div class="pk-list" role="listbox">${opts.map((o, i) => `<button type="button" role="option" class="pk-opt${o.selected ? ' on' : ''}" data-i="${i}" aria-selected="${o.selected}" ${o.disabled ? 'disabled' : ''}><span>${esc(o.text)}</span>${o.selected ? icon('check', 16) : ''}</button>`).join('')}</div></div>`;
    (document.querySelector('.phone') || document.body).appendChild(wrap); picker = wrap;
    requestAnimationFrame(() => wrap.classList.add('open'));
    const on = wrap.querySelector('.pk-opt.on'); const lst = wrap.querySelector('.pk-list');
    if (on) lst.scrollTop = Math.max(0, on.offsetTop - (lst.clientHeight - on.offsetHeight) / 2); // scroll only the list, never the screen behind it
    (on || wrap.querySelector('.pk-opt:not([disabled])') || wrap.querySelector('.pk-x')).focus({ preventScroll: true });
    wrap.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pk="close"], .pk-opt'); if (!b) return;
      if (b.dataset.pk) return closePicker(true);
      const i = +b.dataset.i; if (s.selectedIndex !== i) { s.selectedIndex = i; s.dispatchEvent(new Event('change', { bubbles: true })); }
      closePicker(true);
    });
    const q = wrap.querySelector('.pk-search input');
    if (q) q.addEventListener('input', () => { const v = q.value.trim().toLowerCase(); wrap.querySelectorAll('.pk-opt').forEach((b) => { b.hidden = v && !b.textContent.toLowerCase().includes(v); }); });
    wrap.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); closePicker(true); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const list = [...wrap.querySelectorAll('.pk-opt:not([hidden]):not([disabled])')]; const k = list.indexOf(document.activeElement);
        const n = list[Math.max(0, Math.min(list.length - 1, k + (e.key === 'ArrowDown' ? 1 : -1)))]; if (n) { e.preventDefault(); n.focus(); }
      }
    });
  }
  // pointer taps on a dropdown open the picker (keyboard users keep the normal dropdown)
  document.addEventListener('click', (e) => {
    if (!e.isTrusted || e.detail === 0) return; const s = selectAt(e.clientX, e.clientY); if (!s) return;
    e.preventDefault(); e.stopPropagation(); openPicker(s);
  }, true);
  window.addEventListener('hashchange', () => closePicker());
  window.CF = { db: () => db, projectStats, pnl, costs, reportDef }; // for inspection in DevTools
})();
