/* Project documents: on-device image compression, offline storage (IndexedDB) and PDF export.
   Photos of paper contracts are resized and re-encoded on the phone before they are stored or
   uploaded, keeping enough resolution for small print to stay readable when viewed or printed. */
(function (root) {
  'use strict';

  // ---------- compression settings ----------
  // 2000 px on the long edge is about 170 dpi across an A4 page: body text and signatures stay sharp.
  // We never go below 1600 px (about 140 dpi), which is still comfortable to read and print.
  const LONG_EDGE = 2000;
  const MIN_EDGE = 1600;
  const TARGET = 450 * 1024; // aim for under ~450 KB a page, fine on a weak 3G/4G connection
  const QUALITIES = [0.82, 0.76, 0.7, 0.64];
  const MAX_PDF = 15 * 1024 * 1024;
  const THUMB = 360;

  const toBlob = (c, q) => new Promise((res) => c.toBlob((b) => res(b), 'image/jpeg', q));

  function loadImage(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file); const img = new Image();
      img.onload = () => res({ img, url });
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('unreadable')); };
      img.src = url; // browsers apply the EXIF rotation for <img>, so phone photos come out upright
    });
  }
  function draw(img, w, h) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); // flatten transparent PNGs onto white paper
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    // shrink in halves first: keeps thin pen strokes and small text crisp on big camera photos
    let src = img; let sw = img.naturalWidth || img.width; let sh = img.naturalHeight || img.height;
    while (sw / 2 >= w * 1.0 && sh / 2 >= h * 1.0) {
      const t = document.createElement('canvas'); t.width = Math.round(sw / 2); t.height = Math.round(sh / 2);
      const tx = t.getContext('2d'); tx.imageSmoothingQuality = 'high'; tx.drawImage(src, 0, 0, t.width, t.height);
      src = t; sw = t.width; sh = t.height;
    }
    x.drawImage(src, 0, 0, w, h);
    return c;
  }
  // documents use the defaults above; site photos pass a smaller size
  async function compress(file, { edge: maxEdge = LONG_EDGE, min = MIN_EDGE, target = TARGET } = {}) {
    const origSize = file.size;
    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
      if (file.size > MAX_PDF) throw new Error('PDF is larger than 15 MB');
      return { blob: file, mime: 'application/pdf', size: file.size, origSize, w: 0, h: 0, thumb: '', pages: 1 };
    }
    const { img, url } = await loadImage(file);
    try {
      const W = img.naturalWidth; const H = img.naturalHeight;
      let edge = Math.min(maxEdge, Math.max(W, H));
      let best = null;
      for (let pass = 0; pass < 2 && !best; pass++) {
        const s = edge / Math.max(W, H); const w = Math.round(W * s); const h = Math.round(H * s);
        const c = draw(img, w, h);
        for (const q of QUALITIES) {
          const b = await toBlob(c, q);
          best = { blob: b, w, h, q };
          if (b.size <= target) break;
        }
        if (!pass && best.blob.size > target * 2 && edge > min) { best = null; edge = min; } // very busy photo: one step smaller
      }
      // an already-small JPEG is kept as it is
      if (file.type === 'image/jpeg' && file.size <= best.blob.size && Math.max(W, H) <= maxEdge) best = { blob: file, w: W, h: H, q: 1 };
      const ts = THUMB / Math.max(best.w, best.h); const tc = draw(img, Math.round(best.w * ts), Math.round(best.h * ts));
      return { blob: best.blob, mime: 'image/jpeg', size: best.blob.size, origSize, w: best.w, h: best.h, quality: best.q, thumb: tc.toDataURL('image/jpeg', 0.7), pages: 1 };
    } finally { URL.revokeObjectURL(url); }
  }

  // ---------- storage (IndexedDB, with an in-memory fallback) ----------
  const DBN = 'cf-docs'; const ST = 'docs';
  let dbp = null; let cache = [];
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res) => {
      try {
        const r = indexedDB.open(DBN, 1);
        r.onupgradeneeded = () => r.result.createObjectStore(ST, { keyPath: 'id' });
        r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null);
      } catch (e) { res(null); }
    });
    return dbp;
  }
  function run(mode, fn) {
    return open().then((db) => (db ? new Promise((res, rej) => {
      const tx = db.transaction(ST, mode); const req = fn(tx.objectStore(ST));
      tx.oncomplete = () => res(req && req.result); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error);
    }) : null));
  }
  const byAdded = (a, b) => (a.added < b.added ? -1 : a.added > b.added ? 1 : 0);
  async function init() { try { const saved = (await run('readonly', (s) => s.getAll())) || []; const ids = new Set(saved.map((d) => d.id)); cache = saved.concat(cache.filter((d) => !ids.has(d.id))).sort(byAdded); } catch (e) { /* keep what was added meanwhile */ } return cache; }
  async function put(doc) { cache = cache.filter((d) => d.id !== doc.id).concat(doc).sort(byAdded); try { await run('readwrite', (s) => s.put(doc)); } catch (e) { throw new Error('Phone storage is full'); } return doc; }
  async function remove(id) { cache = cache.filter((d) => d.id !== id); try { await run('readwrite', (s) => s.delete(id)); } catch (e) { /* ignore */ } }
  async function clear() { cache = []; try { await run('readwrite', (s) => s.clear()); } catch (e) { /* ignore */ } }
  const list = (pid) => cache.filter((d) => d.pid === pid && d.kind !== 'photo');
  const photos = (pid) => cache.filter((d) => d.pid === pid && d.kind === 'photo');
  const get = (id) => cache.find((d) => d.id === id);

  // ---------- PDF (A4, one image per page, JPEG embedded as-is) ----------
  function jpegInfo(u8) {
    let i = 2;
    while (i < u8.length) {
      if (u8[i] !== 0xFF) { i++; continue; }
      const m = u8[i + 1]; const len = (u8[i + 2] << 8) | u8[i + 3];
      if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return { h: (u8[i + 5] << 8) | u8[i + 6], w: (u8[i + 7] << 8) | u8[i + 8], n: u8[i + 9] };
      i += 2 + len;
    }
    return null;
  }
  const ascii = (s) => String(s).replace(/[^\x20-\x7E]/g, '').replace(/([()\\])/g, '\\$1');
  async function toPdf(docs, title) {
    const enc = new TextEncoder(); const parts = []; let len = 0; const offs = [];
    const push = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
    const obj = (n, body) => { offs[n] = len; push(`${n} 0 obj\n`); for (const b of [].concat(body)) push(b); push('\nendobj\n'); };
    const imgs = [];
    for (const d of docs) {
      if (d.mime !== 'image/jpeg') continue;
      const u8 = new Uint8Array(await d.blob.arrayBuffer()); const inf = jpegInfo(u8); if (inf) imgs.push({ u8, ...inf });
    }
    if (!imgs.length) throw new Error('No photos to put in a PDF');
    push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    const kids = imgs.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
    const info = 3 + imgs.length * 3;
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, `<< /Type /Pages /Kids [${kids}] /Count ${imgs.length} >>`);
    imgs.forEach((im, i) => {
      const land = im.w > im.h; const PW = land ? 842 : 595; const PH = land ? 595 : 842; const M = 22;
      const s = Math.min((PW - 2 * M) / im.w, (PH - 2 * M) / im.h); const dw = im.w * s; const dh = im.h * s;
      const x = (PW - dw) / 2; const y = (PH - dh) / 2; const p = 3 + i * 3;
      const cs = im.n === 1 ? '/DeviceGray' : im.n === 4 ? '/DeviceCMYK /Decode [1 0 1 0 1 0 1 0]' : '/DeviceRGB';
      const content = `q ${dw.toFixed(2)} 0 0 ${dh.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /Im0 Do Q`;
      obj(p, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 ${p + 2} 0 R >> >> /Contents ${p + 1} 0 R >>`);
      obj(p + 1, [`<< /Length ${content.length} >>\nstream\n`, content, '\nendstream']);
      obj(p + 2, [`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace ${cs} /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.u8.length} >>\nstream\n`, im.u8, '\nendstream']);
    });
    obj(info, `<< /Title (${ascii(title)}) /Producer (ConstructFlow) >>`);
    const xref = len; const n = info + 1;
    let x = `xref\n0 ${n}\n0000000000 65535 f \n`;
    for (let i = 1; i < n; i++) x += String(offs[i]).padStart(10, '0') + ' 00000 n \n';
    push(x + `trailer\n<< /Size ${n} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(parts, { type: 'application/pdf' });
  }

  const kb = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
  root.DOCS = { compress, init, put, remove, clear, list, photos, get, toPdf, kb, all: () => cache, LONG_EDGE };
})(window);
