/* ConstructFlow — clickable PWA prototype.
 * No backend: the sample data comes from data.js; anything you add is kept in this browser (localStorage)
 * and queued as "pending sync" to demonstrate the offline-first behaviour of the real app. */
(function () {
  'use strict';
  const { icon, house, logo, avatar, splashPhoto, face, skyline, statusBar } = window.GFX;
  const t = window.I18N.t;
  const SEED = window.CF_SEED;
  const BASE_CATS = SEED.categories.slice();
  const BASE_MATS = SEED.materials.slice();
  // materials added in the app have one rate (what the owner typed); the built-in ones follow the market rate history
  const seedRateOn = SEED.rateOn;
  SEED.rateOn = (id, date) => { const m = SEED.materials.find((x) => x.id === id); return m && m.custom ? m.rate : seedRateOn(id, date); };
  const CAT_COLORS = ['#0EA5E9', '#F97316', '#84CC16', '#A855F7', '#EF4444', '#14B8A6', '#EAB308', '#6366F1'];
  const KEY = 'cf-proto-v1';
  const TODAY = SEED.DATA_DATE; // demo clock: the data is recorded up to this date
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

  // ================= data store (seed + local changes) =================
  const TABLES = ['projects', 'workers', 'suppliers', 'people', 'materialReceipts', 'attendance', 'payments', 'adjustments', 'receipts', 'assignments'];
  const NO_SUP = { id: 'none', name: 'Supplier not specified', deals: '' };
  let overlay; let db; let ver = 0; const memo = new Map(); let touched = [];
  function freshOverlay() { return { add: {}, edit: {}, pending: [], prefs: { lang: 'en', offline: false }, seq: 1 }; }
  function loadOverlay() { try { return JSON.parse(localStorage.getItem(KEY)) || freshOverlay(); } catch (e) { return freshOverlay(); } }
  function saveOverlay() { try { localStorage.setItem(KEY, JSON.stringify(overlay)); } catch (e) { toast('Storage is full: this change is kept until you reload'); } }
  const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a._ts || 0) - (b._ts || 0));
  function buildDb() {
    SEED.categories = BASE_CATS.concat(overlay.cats || []);
    SEED.materials = BASE_MATS.concat(overlay.mats || []);
    db = {};
    for (const tb of TABLES) db[tb] = SEED[tb].map((r) => ({ ...r }));
    db.projectBudgets = JSON.parse(JSON.stringify(SEED.projectBudgets));
    for (const tb of TABLES) for (const r of overlay.add[tb] || []) db[tb].push({ ...r });
    for (const [tb, recs] of Object.entries(overlay.edit)) {
      for (const [id, f] of Object.entries(recs)) {
        if (tb === 'projectBudgets') { db.projectBudgets[id] = { ...(db.projectBudgets[id] || {}), ...f }; continue; }
        const r = db[tb].find((x) => x.id === id); if (r) Object.assign(r, f);
      }
    }
    for (const tb of ['payments', 'attendance']) db[tb] = db[tb].filter((r) => !r.gone); // removed from a wages entry
    for (const p of db.payments) { if (p.cat === 'equipment') p.cat = 'transport'; if (p.kind === 'expense') { delete p.funding; p.common = true; } } // expenses use the common project fund
    for (const b of Object.values(db.projectBudgets)) if ('equipment' in b) { b.transport = (b.transport || 0) + b.equipment; delete b.equipment; }
    for (const tb of ['materialReceipts', 'attendance', 'payments', 'adjustments', 'receipts']) db[tb].sort(byDate);
    if (db.materialReceipts.some((r) => r.sid === NO_SUP.id)) db.suppliers.push({ ...NO_SUP }); // unpaid purchases with no supplier still count as dues
    ver++; memo.clear();
  }
  const M = (key, fn) => { if (memo.has(key)) return memo.get(key); const v = fn(); memo.set(key, v); return v; };
  const newId = (p) => `${p}N${overlay.seq++}`;
  function addRec(tb, rec) { rec._ts = Date.now() + overlay.seq; (overlay.add[tb] ||= []).push(rec); touched.push(rec.id); return rec; }
  function editRec(tb, id, fields) {
    const added = (overlay.add[tb] || []).find((r) => r.id === id);
    if (added) Object.assign(added, fields);
    else { overlay.edit[tb] ||= {}; overlay.edit[tb][id] = { ...(overlay.edit[tb][id] || {}), ...fields }; }
    touched.push(id);
  }
  function commit(label) {
    if (touched.length) overlay.pending.push({ label, ids: touched, at: Date.now() });
    touched = []; saveOverlay(); buildDb(); scheduleSync();
  }
  const pendingIds = () => M('pendingIds', () => new Set(overlay.pending.flatMap((b) => b.ids)));
  const isPending = (id) => pendingIds().has(id);

  // ---------- sync simulation ----------
  let syncTimer = null; let syncing = false;
  const isOnline = () => navigator.onLine && !overlay.prefs.offline;
  function scheduleSync() {
    clearTimeout(syncTimer);
    if (isOnline() && overlay.pending.length) syncTimer = setTimeout(doSync, 1500);
  }
  function doSync() {
    if (!isOnline() || !overlay.pending.length || syncing) return;
    syncing = true; refreshSyncChip();
    setTimeout(() => {
      const n = overlay.pending.length;
      overlay.pending = []; saveOverlay(); memo.clear(); syncing = false;
      toast(`Synced ${n} change${n > 1 ? 's' : ''} to the server`);
      render({ keepScroll: true });
    }, 1300);
  }
  window.addEventListener('online', () => { render({ keepScroll: true }); scheduleSync(); });
  window.addEventListener('offline', () => render({ keepScroll: true }));

  // ================= lookups =================
  const proj = (id) => db.projects.find((p) => p.id === id);
  const person = (id) => db.people.find((p) => p.id === id) || { id, name: 'Unknown', role: '' };
  const supplier = (id) => db.suppliers.find((s) => s.id === id) || { id, name: 'Unknown supplier' };
  const worker = (id) => db.workers.find((w) => w.id === id) || { id, name: 'Unknown', trade: '', wage: 0 };
  const mat = (id) => SEED.materials.find((m) => m.id === id);
  const cat = (id) => SEED.categories.find((c) => c.id === id) || { id, en: id, ml: id, color: '#888' };
  const catName = (id) => (window.I18N.getLang() === 'ml' ? cat(id).ml : cat(id).en);
  const activeProjects = () => db.projects.filter((p) => p.status === 'active');
  const openProjects = () => db.projects.filter((p) => p.status !== 'completed'); // on going and stopped: money is still owed on both
  const firstPid = () => (activeProjects()[0] || db.projects[0]).id;
  // site status: label and colour class (green completed, yellow on going, red stopped)
  const siteState = (p) => (p.status === 'completed' ? ['Completed', 'done'] : p.status === 'stopped' ? ['Stopped', 'stop'] : ['On Going', 'act']);
  const siteIcon = (p, size) => `<span class="hs-ic st-${siteState(p)[1]}">${icon({ act: 'crane', stop: 'pause', done: 'houseCheck' }[siteState(p)[1]], size)}</span>`; // a different icon and colour for each status
  // drawing at the top of a site's Overview: building work with a crane, a halted building behind a barrier, or a finished house
  function siteScene(p) {
    const st = siteState(p)[1]; const k = Math.max(0, db.projects.indexOf(p)) % 3;
    const win = (x, y, cols, rows) => { let d = ''; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) d += `M${x + c * 9} ${y + r * 9}h5v5h-5z`; return `<path class="w" d="${d}"/>`; };
    const back = '<path opacity=".28" d="M0 60V42h16v-8h18v14h14V36h16v12h22V38h18v10h20V34h18v12h18v14z"/>';
    const shell = [
      `<path opacity=".95" d="M84 60V36h44v24z"/><path opacity=".7" d="M128 60V45h20v15z"/>${win(89, 40, 4, 2)}<path opacity=".95" d="M86 36v-6h2v6zM98 36v-6h2v6zM110 36v-6h2v6zM124 36v-6h2v6z"/>`,
      `<path opacity=".95" d="M92 60V34h28v26z"/><path opacity=".7" d="M120 60V42h28v18zM78 60V48h14v12z"/>${win(97, 38, 2, 2)}${win(125, 46, 2, 1)}<path opacity=".95" d="M94 34v-5h2v5zM105 34v-5h2v5zM116 34v-5h2v5z"/>`,
      `<path opacity=".95" d="M80 60V40h32v20z"/><path opacity=".7" d="M112 60V34h32v26z"/>${win(85, 44, 3, 1)}${win(117, 38, 3, 2)}<path opacity=".95" d="M82 40v-6h2v6zM95 40v-6h2v6zM108 40v-6h2v6z"/>`][k];
    const crane = '<path fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round" d="M66 60V9M70 60V9M66 54l4-6-4-6 4-6-4-6 4-6-4-6M58 60h20M26 15h58M68 7l-36 8M68 7l14 8M36 15v9"/><path d="M32 24h8v6h-8zM78 15h7v6h-7z"/>';
    const halt = '<path d="M54 44h38v7H54zM58 51h3v9h-3zM85 51h3v9h-3z"/><path class="w" d="M59 44h6l-5 7h-6zM71 44h6l-5 7h-6zM83 44h6l-5 7h-6z"/>';
    const home = '<circle cx="42" cy="17" r="7" opacity=".55"/><path opacity=".75" d="M62 60V48h2v12zM63 32c6 0 9 5 9 9s-4 8-9 8-9-4-9-8 3-9 9-9zM147 60v-9h2v9zM148 39c4 0 7 4 7 7s-3 6-7 6-7-3-7-6 3-7 7-7z"/><path d="M80 60V43h54v17z" opacity=".95"/><path d="M74 44l33-17 33 17z"/><path class="w" d="M102 47h10v13h-10zM86 47h9v7h-9zM119 47h9v7h-9z"/>';
    const front = st === 'done' ? home : st === 'stop' ? shell + halt : crane + shell;
    return `<svg viewBox="0 0 320 60" preserveAspectRatio="xMidYMax slice" fill="#fff" aria-hidden="true">${back}<g transform="translate(160)">${back}</g><g transform="translate(62)">${front}</g></svg>`;
  }
  const siteProgress = (p) => (p.status === 'completed' ? 100 : Math.max(0, Math.min(100, Math.round(+p.progress || 0))));
  const byP = (tb, pid) => M(`${tb}:${pid}`, () => (pid ? db[tb].filter((r) => r.pid === pid) : db[tb]));
  const inRange = (d, r) => !r || ((!r.from || d >= r.from) && (!r.to || d <= r.to));
  const rk = (r) => (r ? `${r.from || ''}~${r.to || ''}` : '');

  // ================= calculations =================
  function costs(pid, range) {
    return M(`costs:${pid}:${rk(range)}`, () => {
      const c = Object.fromEntries(SEED.categories.map((ct) => [ct.id, 0]));
      for (const m of byP('materialReceipts', pid)) if (inRange(m.date, range)) c.materials += m.amount;
      for (const a of byP('attendance', pid)) if (inRange(a.date, range)) c.labour += a.wage;
      for (const p of byP('payments', pid)) if ((p.kind === 'expense' || p.kind === 'wages') && inRange(p.date, range)) c[p.cat] = (c[p.cat] || 0) + p.amount;
      c.total = sum(Object.values(c));
      return c;
    });
  }
  const cashOut = (pid, range) => M(`out:${pid}:${rk(range)}`, () => sum(byP('payments', pid).filter((p) => inRange(p.date, range)), (p) => p.amount));
  function fundsIn(pid, range) {
    return M(`in:${pid}:${rk(range)}`, () => {
      const r = byP('receipts', pid).filter((x) => inRange(x.date, range));
      const revenue = sum(r.filter((x) => x.type === 'revenue'), (x) => x.amount);
      const investment = sum(r.filter((x) => x.type === 'investment'), (x) => x.amount);
      return { revenue, investment, total: revenue + investment };
    });
  }
  function supplierStats(sid, pid) {
    return M(`sup:${sid}:${pid}`, () => {
      const purchases = sum(byP('materialReceipts', pid).filter((m) => m.sid === sid), (m) => m.amount);
      const paid = sum(byP('payments', pid).filter((p) => p.kind === 'supplier' && p.sid === sid), (p) => p.amount);
      return { purchases, paid, due: purchases - paid };
    });
  }
  // what is still owed on each receipt: a payment made with the entry settles that receipt, other supplier payments settle the oldest first
  const receiptDues = (sid, pid) => M(`rd:${sid}:${pid}`, () => {
    const recs = byP('materialReceipts', pid).filter((r) => r.sid === sid); const due = Object.fromEntries(recs.map((r) => [r.id, r.amount])); let pool = 0;
    for (const p of byP('payments', pid)) if (p.kind === 'supplier' && p.sid === sid) { const own = p.rid && due[p.rid] !== undefined ? Math.min(due[p.rid], p.amount) : 0; if (own) due[p.rid] -= own; pool += p.amount - own; }
    for (const r of recs) { const x = Math.min(due[r.id], pool); due[r.id] -= x; pool -= x; }
    return due;
  });
  const receiptDue = (r) => receiptDues(r.sid, r.pid)[r.id] || 0;
  const payPill = (r) => { const d = receiptDue(r); return d <= 0 ? `<span class="spill ok">${t('Paid')}</span>` : d < r.amount ? `<span class="spill part">${t('Part paid')}</span>` : `<span class="spill due">${t('Unpaid')}</span>`; };
  function workerLedger(wid, pid) {
    return M(`wl:${wid}:${pid}`, () => {
      const att = byP('attendance', pid).filter((a) => a.wid === wid);
      const pays = byP('payments', pid).filter((p) => p.wid === wid);
      const adj = byP('adjustments', pid).filter((a) => a.wid === wid);
      const days = sum(att, (a) => (a.status === 'present' ? 1 : a.status === 'half' ? 0.5 : 0));
      const own = sum(att, (a) => a.amt || 0); // this worker's part of a daily total, when it was entered: earned and paid together
      const earned = sum(att, (a) => a.wage) + own;
      const salary = sum(pays.filter((p) => p.kind === 'salary'), (p) => p.amount) + own;
      const advances = sum(pays.filter((p) => p.kind === 'advance'), (p) => p.amount);
      const recovered = sum(adj, (a) => a.amount);
      return { days, earned, salary, advances, recovered, advBal: advances - recovered, due: earned - salary - recovered };
    });
  }
  function personFunds(pr, pid, exceptPayment) {
    return M(`pf:${pr}:${pid}:${exceptPayment || ''}`, () => {
      const received = sum(byP('receipts', pid).filter((r) => r.person === pr), (r) => r.amount);
      let used = 0;
      for (const p of byP('payments', pid)) if (p.id !== exceptPayment) for (const f of p.funding || []) if (f.person === pr) used += f.amount;
      return { received, used, balance: received - used };
    });
  }
  const projectPeople = (pid) => M(`pp:${pid}`, () => {
    const ids = new Set(byP('receipts', pid).map((r) => r.person));
    return db.people.filter((p) => ids.has(p.id));
  });
  function wageTotals(pid) {
    return M(`wt:${pid}`, () => {
      const wids = [...new Set(byP('attendance', pid).map((a) => a.wid).concat(byP('payments', pid).filter((p) => p.wid).map((p) => p.wid)))];
      let due = 0, advBal = 0, earned = 0, paid = 0;
      for (const w of wids) { const l = workerLedger(w, pid); due += l.due; advBal += l.advBal; earned += l.earned; paid += l.salary + l.advances; }
      return { due, advBal, earned, paid };
    });
  }
  function supplierDueForProject(pid) { return sum(db.suppliers, (s) => Math.max(0, supplierStats(s.id, pid).due)); }
  function projectStats(pid) {
    return M(`ps:${pid}`, () => {
      const p = proj(pid); const c = costs(pid); const f = fundsIn(pid); const paid = cashOut(pid);
      const w = wageTotals(pid); const supDue = sum(db.suppliers, (s) => supplierStats(s.id, pid).due);
      return {
        p, cost: c.total, costs: c, paid, revenue: f.revenue, investment: f.investment, received: f.total,
        available: f.total - paid, supDue, wageDue: w.due, advBal: w.advBal,
        used: pct(c.total, p.budget), remaining: p.budget - c.total, over: c.total > p.budget,
      };
    });
  }
  function pnl(pid) {
    const s = projectStats(pid); const p = s.p;
    const finalCost = s.paid + s.supDue + s.wageDue - s.advBal; // equals accrued cost
    return {
      p, revenue: s.revenue, investment: s.investment, cashPaid: s.paid, supDue: s.supDue, wageDue: s.wageDue, advBal: s.advBal,
      finalCost, costs: s.costs, profit: s.revenue - finalCost, contract: p.contract, receivable: p.contract - s.revenue,
    };
  }
  function portfolio() {
    return M('portfolio', () => {
      const act = openProjects();
      const budget = sum(act, (p) => p.budget); const cost = sum(act, (p) => projectStats(p.id).cost);
      const available = sum(act, (p) => projectStats(p.id).available);
      return { budget, cost, available, count: act.length };
    });
  }
  const currentSite = (wid) => {
    const a = db.assignments.filter((x) => x.wid === wid && x.from <= TODAY && (!x.to || x.to >= TODAY));
    return a.length ? a[a.length - 1].pid : null;
  };
  const crewOn = (pid, date) => db.workers.filter((w) => db.assignments.some((a) => a.wid === w.id && a.pid === pid && a.from <= date && (!a.to || a.to >= date)));
  const attOn = (wid, pid, date) => byP('attendance', pid).find((a) => a.wid === wid && a.date === date);

  // ---------- daily wages: one payment per site and working date, for all the workers who worked that day ----------
  // attendance rows with `day` belong to that payment. Rows with a wage and no `day` are older entries, recorded and paid worker by worker.
  const dayEntry = (pid, date) => byP('payments', pid).find((p) => p.kind === 'wages' && p.date === date);
  const dayCrew = (pay) => byP('attendance', pay.pid).filter((a) => a.day === pay.id);
  const oldWage = (a) => !!a && !a.day && a.wage > 0;
  // who can be picked for a date: assigned to the site on that date or now, or already recorded there
  function wageCrew(pid, date) {
    const p = proj(pid); const ids = new Set(crewOn(pid, date).concat(p.status === 'completed' ? [] : crewOn(pid, TODAY)).map((w) => w.id));
    for (const a of byP('attendance', pid)) if (a.date === date && (a.day || a.wage > 0)) ids.add(a.wid);
    return db.workers.filter((w) => ids.has(w.id));
  }
  const nWorkers = (n) => `${n} ${n === 1 ? t('worker') : t('workers')}`;
  const wageDays = (pid) => M(`wd:${pid}`, () => {
    const by = {}; const at = (d) => (by[d] ||= { date: d, n: 0, amount: 0, ids: [] });
    for (const a of byP('attendance', pid)) if (a.day || a.wage > 0) { const x = at(a.date); x.n++; x.amount += a.wage; }
    for (const p of byP('payments', pid)) if (p.kind === 'wages') { const x = at(p.date); x.amount += p.amount; x.ids.push(p.id); if (p.attachment) x.shot = true; }
    return Object.values(by).sort((a, b) => (a.date < b.date ? 1 : -1));
  });

  // g: now = needs attention, due = payments due, info = updates. body is a function so it follows the current language.
  function notifications() {
    return M('notes', () => {
      const out = [];
      for (const p of openProjects()) {
        const s = projectStats(p.id); const spent = () => `${t('Spent')} ${inrK(s.cost)} / ${inrK(p.budget)}`; const budget = `#/site/${p.id}/budget`;
        if (s.over) out.push({ g: 'now', icon: 'alert', tone: 'red', kind: 'Over budget', who: p.name, val: `+${inr(-s.remaining)}`, body: spent, bar: 100, go: budget });
        else if (s.used >= 90) out.push({ g: 'now', icon: 'alert', tone: 'orange', kind: 'Budget almost used', who: p.name, val: `${s.used}%`, body: spent, bar: s.used, go: budget });
        const marked = byP('attendance', p.id).some((a) => a.date === TODAY);
        if (p.status === 'active' && !marked && crewOn(p.id, TODAY).length) out.push({ g: 'now', icon: 'clock', tone: 'orange', kind: 'Wages not entered', who: p.name, body: () => `${t('Today')} · ${nWorkers(crewOn(p.id, TODAY).length)}`, go: `#/wages?site=${p.id}`, btn: ['Enter Wages', `#/wages?site=${p.id}`, 'Enter'] });
        if (s.available < 150000) out.push({ g: 'now', icon: 'wallet', tone: 'red', kind: 'Low funds', who: p.name, val: inr(s.available), body: () => t('Available for this site'), go: `#/site/${p.id}/funds`, btn: ['Receive Funds', `#/new/receipt?site=${p.id}`, 'Add'] });
      }
      const dues = db.suppliers.map((sp) => ({ sp, due: sum(db.projects, (p) => supplierStats(sp.id, p.id).due) })).filter((x) => x.due > 50000).sort((a, b) => b.due - a.due);
      for (const { sp, due } of dues.slice(0, 2)) out.push({ g: 'due', icon: 'truck', tone: 'sky', kind: 'Supplier payment due', who: sp.name, val: inr(due), body: () => '', go: `#/supplier/${sp.id}`, btn: ['Pay Supplier', `#/new/supplier-payment?supplier=${sp.id}`, 'Pay now'] });
      const wd = sum(openProjects(), (p) => projectStats(p.id).wageDue);
      if (wd > 0) out.push({ g: 'due', icon: 'users', tone: 'purple', kind: 'Wages due', who: 'All sites', val: inr(wd), body: () => t('Settled on Saturday'), go: '#/workers' });
      for (const p of db.projects.filter((x) => x.status === 'completed')) { const r = pnl(p.id); out.push({ g: 'info', icon: 'trophy', tone: r.profit < 0 ? 'red' : 'green', kind: 'Final P&L ready', who: p.name, val: inr(Math.abs(r.profit)), good: r.profit >= 0, body: () => `${t(r.profit < 0 ? 'Loss' : 'Profit')}`, go: `#/site/${p.id}/pnl` }); }
      return out;
    });
  }

  function activity(pid, limit = 6) {
    const items = [];
    for (const m of byP('materialReceipts', pid)) {
      const it = m.items[0]; const mt = mat(it.mat);
      items.push({ date: m.date, ts: m._ts, id: m.id, icon: 'cart', tone: 'green', title: 'Material Purchase', sub: [mt.short, it.qty ? qtyFmt(it.qty, it.unit) : ''].filter(Boolean).join(' - '), amount: -m.amount, pid: m.pid, act: 'mr-detail' });
    }
    for (const r of byP('receipts', pid)) items.push({ date: r.date, ts: r._ts, id: r.id, icon: 'rupee', tone: 'blue', title: r.type === 'revenue' ? 'Client Payment' : 'Funds Received', sub: `${person(r.person).name}`, amount: r.amount, pid: r.pid, go: `#/person/${r.person}` });
    const wages = {};
    for (const p of byP('payments', pid)) {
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
    finPeriod: 'month', finFrom: '2026-10-01', finTo: TODAY, finSite: '', fundsSite: 'P1', fundsPay: null,
    workersSite: '', workersQuery: '', reportTab: 'site', rp: 'all', rFrom: '', rTo: '', reportSite: 'P1', pnlSite: 'P4', expFilter: 'all', expLimit: 25,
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
  const SHOW_EXCEL = false; const SHOW_MORE = false; const SHOW_MENU = false;
  // ================= small components =================
  const navItem = (go, ic, label, active) => `<button class="nav-it${active ? ' on' : ''}" data-go="${go}">${icon(ic, 22)}<span>${t(label)}</span></button>`;
  function bottomNav(active) {
    return `<nav class="bnav${active === 'home' ? ' dark' : ''}" aria-label="Main">${navItem('#/home', 'home', 'Home', active === 'home')}${navItem('#/sites', 'sites', 'Sites', active === 'sites')}
      <button class="fab" data-act="fab" aria-label="Add new entry">${icon('plus', 28)}</button>
      ${navItem('#/reports', 'reports', 'Reports', active === 'reports')}${SHOW_MORE ? navItem('#/more', 'more', 'More', active === 'more') : `<button class="nav-it" data-act="wages-pick">${icon('users', 22)}<span>${t('Wages')}</span></button>`}</nav>`;
  }
  function syncChip() {
    const n = overlay.pending.length;
    if (syncing) return `<button class="sync-chip" data-go="#/settings">${icon('refresh', 16, 'spin')}<span>Syncing</span></button>`;
    if (!isOnline()) return `<button class="sync-chip off" data-go="#/settings">${icon('cloudOff', 16)}<span>${t('Offline')}${n ? ' · ' + n : ''}</span></button>`;
    if (n) return `<button class="sync-chip" data-go="#/settings">${icon('cloud', 16)}<span>${n} pending</span></button>`;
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
  const inp = (name, type, val = '', attrs = '') => `<input name="${name}" type="${type}" value="${esc(val)}" ${attrs}>`;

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
    focusFirst(el.querySelector('form'));
  }
  // An add / edit form opens with its first field to fill in already selected. Dates and dropdowns that already have a value
  // (such as the site) are passed over, so the person can start typing straight away.
  function focusFirst(f) {
    if (!f) return;
    const els = [...f.elements].filter((e) => /^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) && !['hidden', 'file'].includes(e.type) && !e.disabled && e.offsetParent);
    const el = els.find((e) => (e.tagName === 'SELECT' ? !e.value && e.name !== 'mgrp' : e.type !== 'date')) || els[0]; if (!el) return;
    el.focus({ preventScroll: true });
    if (el.type === 'number' && el.value) el.select(); // a suggested amount: typing replaces it
    else if (/^(text|textarea)$/.test(el.type)) el.setSelectionRange(el.value.length, el.value.length);
    const sc = el.closest('.scroll'); if (sc) { const r = el.getBoundingClientRect(); const b = sc.getBoundingClientRect(); if (r.top < b.top || r.bottom > b.bottom) el.scrollIntoView({ block: 'center' }); }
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
    splashTimer = setTimeout(() => { if (route().name === 'splash') replaceTo(sessionStorage.getItem('cf-unlocked') ? '#/home' : '#/login'); }, 2000);
    return {
      nav: false, html: `<div class="splash">
      <div class="splash-top">${logo(92)}<div class="brand">Construct<span>Flow</span></div><div class="tag">${t('Build')} • ${t('Track')} • ${t('Grow')}</div></div>
      <div class="splash-art">${splashPhoto()}${skyline()}</div>
      <div class="splash-bottom"><p class="splash-line">${t('Smart Construction Management at')} <span>${t('Your Fingertips')}</span></p>
      <div class="spinner" role="status" aria-label="Loading"></div><p class="muted-w">${t('Getting Started...')}</p></div></div>`,
    };
  }
  let pin = '';
  function vLogin() {
    pin = '';
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'bio', '0', 'del'];
    return {
      nav: false, html: `<div class="login">${logo(72)}<div class="brand sm">Construct<span>Flow</span></div>
      <p class="welcome">Welcome back, Shijesh</p><p class="muted-w">${t('Enter your PIN')}</p>
      <div class="pin-dots" aria-live="polite">${[0, 1, 2, 3].map(() => '<i></i>').join('')}</div>
      <div class="keypad">${keys.map((k) => k === 'bio' ? `<button class="key ghost" data-act="pin-bio" aria-label="Unlock with fingerprint">${icon('lock', 22)}</button>`
        : k === 'del' ? `<button class="key ghost" data-act="pin-del" aria-label="Delete digit">${icon('back', 22)}</button>`
          : `<button class="key" data-act="pin" data-d="${k}">${k}</button>`).join('')}</div>
      <p class="hint-w">Prototype: any 4-digit PIN unlocks</p></div>`,
    };
  }
  function unlock() { sessionStorage.setItem('cf-unlocked', '1'); depth = 0; replaceTo('#/home'); }

  // one action: a small coloured icon and a short label (Home, the site page and the + menu)
  const qaBtn = (attrs, ic, label) => `<button ${attrs}><span class="qa-ic i-${ic}">${icon(ic, 18)}</span><span>${t(label)}</span></button>`;
  const quickRow = () => `<div class="qa qa-home" role="toolbar" aria-label="${t('Quick Actions')}">
      ${qaBtn('data-go="#/new/site"', 'sites', 'Add Site')}${qaBtn('data-go="#/new/receipt"', 'rupee', 'Receive Funds')}${qaBtn('data-go="#/new/expense"', 'receipt', 'Add Expense')}
      ${qaBtn('data-go="#/new/material"', 'cart', 'Add Material')}${qaBtn('data-act="workers-pick"', 'hardhat', 'Add Workers')}${qaBtn('data-act="wages-pick"', 'users', 'Wages')}</div>`;
  const siteQuickRow = (pid) => `<div class="qa qa-site" role="toolbar" aria-label="${t('Quick Actions')}">
      ${qaBtn(`data-go="#/new/expense?site=${pid}"`, 'receipt', 'Add Expense')}${qaBtn(`data-go="#/new/receipt?site=${pid}"`, 'rupee', 'Add Income')}${qaBtn(`data-go="#/new/material?site=${pid}"`, 'cart', 'Add Material')}
      ${qaBtn(`data-go="#/wages?site=${pid}"`, 'users', 'Wages')}${qaBtn(`data-go="#/new/expense?site=${pid}&cat=transport"`, 'truck', 'Equipment')}</div>`;
  const wface = (w, size = 44) => (w.photo ? `<img class="w-photo" src="${w.photo}" width="${size}" height="${size}" alt="" style="width:${size}px;height:${size}px">` : face(w.name, size));
  const HOME_SITES = 10; // two columns; with more sites the last one becomes "+N more"
  const HOME_ACTIVITY = 8;
  function vHome() {
    const notes = notifications().length;
    const list = ['active', 'stopped', 'completed'].flatMap((st) => db.projects.filter((p) => p.status === st));
    const more = list.length > HOME_SITES;
    const row = (p) => `<button class="hs" data-go="#/site/${p.id}" aria-label="${esc(p.name)}, ${t(siteState(p)[0])}"><span class="hs-top">${siteIcon(p, 15)}${sitePill(p)}</span>
          <span class="hs-name"><b>${esc(p.name)}</b><small>${icon('pin', 11)}<i>${esc(p.location)}</i></small></span></button>`;
    return {
      nav: 'home', html: `<header class="hdr"><div class="tb">${SHOW_MENU ? `<button class="icon-btn w" data-go="#/more" aria-label="Menu">${icon('menu')}</button>` : ''}<span class="hdr-logo">${logo(34)}</span>
        <div class="tb-title"><h1>ConstructFlow</h1><p>${t('Hello')}, Shijesh</p></div>
        <div class="tb-actions"><span data-syncslot>${syncChip()}</span><button class="icon-btn w bell" data-act="bell" aria-haspopup="dialog" aria-expanded="${!!document.getElementById('np')}" aria-label="${t('Notifications')}, ${notes}">${icon('bell')}${notes ? `<span class="badge">${notes}</span>` : ''}</button></div></div></header>
      <div class="body">
        ${sectionHead(t('Sites'), `<button class="link" data-go="#/sites">${t('View All')} ${icon('chevron', 12)}</button>`)}
        <div class="hs-grid" role="group" aria-label="${t('Sites')}">${list.slice(0, more ? HOME_SITES - 1 : HOME_SITES).map(row).join('')}${more ? `<button class="hs hs-more" data-go="#/sites"><span class="hs-ic">${icon('more', 15)}</span><b>+${list.length - HOME_SITES + 1} more</b></button>` : ''}</div>
        ${sectionHead(t('Quick Actions'))}
        ${quickRow()}
        ${sectionHead(t('Recent Activity'), `<button class="link" data-go="#/activity">${t('View All')} ${icon('chevron', 12)}</button>`)}
        <div class="card list act-card">${actDays(activity(null, HOME_ACTIVITY)).map((g) => actHead(g) + g.items.map(actItem).join('')).join('')}</div>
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
      nav: 'sites', html: `${topbar(esc(p.name), { sub: `${esc(p.location)}${p.area ? ` · ${num(p.area)} sq ft` : ''}`, actions: `<button class="icon-btn w" data-act="site-menu" data-id="${id}" aria-label="Site options">${icon('more', 20)}</button>` })}
      <div class="body">
        <div class="card qa-card">${siteQuickRow(id)}</div>
        <div class="tabs" role="tablist">${SITE_TABS.map(([k, l]) => `<button role="tab" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}" data-act="site-tab" data-v="#/site/${id}/${k}">${t(l)}${k === 'docs' && DOCS.list(id).length ? ` <span class="tab-n">${DOCS.list(id).length}</span>` : ''}</button>`).join('')}</div>
        ${body(p, s)}
      </div>`,
    };
  }
  function siteOverview(p, s) {
    const cl = person(p.client); const done = p.status === 'completed';
    const cell = (ic, label, v) => `<div>${icon(ic, 15)}<span><small>${t(label)}</small><b>${v}</b></span></div>`;
    const pays = byP('payments', p.id);
    return `<div class="card so-card st-${siteState(p)[1]}"><div class="pc-art">${siteScene(p)}${sitePill(p)}</div><div class="so-top">${progRow(p)}</div>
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
      ${chips('exp-filter', [['all', t('All')]].concat(SEED.categories.map((ct) => [ct.id, ct.id === 'transport' ? t('Equip. & Transport') : catName(ct.id)])), f)}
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
    const incomeHtml = `<div class="card list">${clients.map(({ pr, total }) => `<div class="li static">${face(pr.name, 32)}<span class="li-main"><b>${esc(pr.name)}</b></span><span class="li-amt pos">${inr(total)}</span></div>`).join('') || empty('No client income yet.', 'rupee')}</div>`;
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
    return `<div class="card loan-card"><div class="lc-top">${face(pr.name, 32)}<span class="li-main"><b>${esc(pr.name)}</b><span>${esc(pr.role)}${pr.phone ? ` · ${esc(pr.phone)}` : ''}</span></span><span class="li-amt pos">${inr(r.amount)}</span></div>
      ${kv([[t('Notes'), `<span class="pre">${esc(r.note || '—')}</span>`], [t('Date'), dFmt(r.date)], [t('Payment mode'), `${esc(r.mode)}${r.ref && r.ref !== r.note ? ` · ${esc(r.ref)}` : ''}`]])}${pendingTag(r.id)}</div>`;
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
    return `<div class="card">${sectionHead(t('Budget vs Actual'))}${SEED.categories.map((ct) => {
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
    ])}<h3 class="h3">Cost by category</h3>${kv(SEED.categories.map((ct) => [catName(ct.id), inr(r.costs[ct.id])]))}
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
    for (const r of all) { const it = r.items[0]; const x = (by[it.mat] ||= { id: it.mat, qty: 0, unit: it.unit, amount: 0, qAmt: 0, n: 0, last: '', due: 0, sups: new Set() }); x.amount += r.amount; x.n++; x.due += receiptDue(r); if (it.qty) { x.qty += it.qty; x.qAmt += r.amount; } if (r.date > x.last) x.last = r.date; if (r.sid !== NO_SUP.id) x.sups.add(supplier(r.sid).name); }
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
    const r = db.materialReceipts.find((x) => x.id === id); if (!r) return;
    const it = r.items[0]; const m = mat(it.mat); const due = receiptDue(r); const none = r.sid === NO_SUP.id;
    openSheet(`<div class="row between"><b class="big">${esc(m.name)}</b>${payPill(r)}</div>
      ${kv([[t('Category'), t(m.group)], it.qty && [t('Quantity'), qtyFmt(it.qty, it.unit)], it.rate && [t('Rate'), inr(it.rate)], [t('Site'), `<a href="#/site/${r.pid}/materials">${esc(proj(r.pid).name)}</a>`], [t('Supplier'), none ? '—' : `<a href="#/supplier/${r.sid}">${esc(supplier(r.sid).name)}</a>`], [t('Date'), dFmt(r.date)], [t('Invoice no.'), esc(r.invoice || '—')], r.vehicle && ['Vehicle', esc(r.vehicle)], due > 0 && [t('Unpaid'), `<span class="neg">${inr(due)}</span>`], [t('Total amount'), inr(r.amount), 'tot']])}
      ${r.attachment ? `<button class="att-btn" data-act="bill-open" data-id="${r.id}" aria-label="Open the bill photo"><img class="att" src="${r.attachment}" alt="Attached bill"></button>` : `<p class="muted small">${icon('image', 14)} No bill photo attached.</p>`}
      ${due > 0 ? `<button class="btn green block" data-go="#/new/supplier-payment?supplier=${r.sid}&site=${r.pid}">${icon('rupee', 16)} ${t('Pay Supplier')}</button>` : ''}${pendingTag(r.id)}`, { title: 'Material receipt' });
  }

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
      <div class="card">${sectionHead('Costs incurred in this period')}${kv(SEED.categories.map((ct) => [catName(ct.id), inr(c[ct.id])]).concat([[t('Total'), inr(c.total), 'tot']]))}
      <p class="muted small">Received and paid are cash movements. Costs incurred count materials when delivered and wages when earned.</p></div></div>`,
    };
  }

  // ---------- fund utilization ----------
  const SPLIT_COLORS = ['#2F6BFF', '#C8E62E', '#F59E0B', '#8B5CF6', '#14B8A6', '#EC4899'];
  function vFunds() {
    const pid = ui.fundsSite; const s = projectStats(pid);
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
        [t('Payment mode'), esc(p.mode)], p.ref ? ['Reference', esc(p.ref)] : null, p.paidBy && !p.common ? [t('Paid by'), esc(person(p.paidBy).name)] : null,
        p.common ? [t('Paid from'), t('Common project fund')] : null])}${pendingTag(p.id)}</div>
      ${crew.length ? `<div class="card list">${sectionHead(`${t('Workers')} <span class="muted small">${crew.length}</span>`)}${crew.map((a) => { const w = worker(a.wid); return `<button class="li act" data-go="#/worker/${w.id}">${wface(w, 30)}<span class="li-main"><b>${esc(w.name)}</b><span>${esc(w.trade)}</span></span>${a.amt ? `<span class="li-amt">${inr(a.amt)}</span>` : ''}</button>`; }).join('')}</div>
        <button class="btn ghost block" data-go="#/wages?site=${p.pid}&date=${p.date}">${icon('edit', 16)} ${t('Edit wages')}</button>` : ''}
      ${p.common ? '' : `<div class="card">${sectionHead(t('Whose Fund'), `<button class="link" data-act="edit-alloc" data-id="${p.id}">${icon('edit', 14)} Edit</button>`)}
        ${(p.funding || []).map((f, i) => `<div class="alloc-r"><i style="background:${SPLIT_COLORS[i % SPLIT_COLORS.length]}"></i><span>${esc(person(f.person).name)}</span><b>${inr(f.amount)}</b><em>${pct(f.amount, p.amount)}%</em></div>`).join('')}
        ${p.paidBy && !(p.funding || []).some((f) => f.person === p.paidBy) ? `<p class="note">${icon('info', 14)} Paid by ${esc(person(p.paidBy).name)} using another person's fund.</p>` : ''}</div>`}
      ${p.attachment ? `<div class="card">${p.kind === 'wages' ? sectionHead(t('GPay screenshot')) : ''}<button class="att-btn" data-act="pay-shot" data-id="${p.id}" aria-label="Open the attached photo"><img class="att" src="${p.attachment}" alt="Attached photo"></button></div>` : ''}</div>`,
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
    const m = ui.workerMonth; const months = [...new Set(db.attendance.filter((a) => a.wid === id).map((a) => a.date.slice(0, 7)))].sort();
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
    const tx = [...db.receipts.filter((r) => r.person === id).map((r) => ({ date: r.date, amt: r.amount, label: `${r.type === 'revenue' ? 'Client payment' : 'Loan'} · ${r.note || ''}`, pid: r.pid, id: r.id })),
      ...db.payments.flatMap((pay) => (pay.funding || []).filter((f) => f.person === id).map((f) => ({ date: pay.date, amt: -f.amount, label: pay.kind === 'supplier' ? `Used: ${supplier(pay.sid).name}` : pay.wid ? `Used: wages – ${worker(pay.wid).name}` : `Used: ${pay.desc}`, pid: pay.pid, id: pay.id, go: `#/payment/${pay.id}` })))].sort((a, b) => (a.date < b.date ? 1 : -1));
    return {
      nav: 'more', html: `${topbar(esc(p.name), { sub: esc(p.role) })}<div class="body">
      <div class="grid3"><div class="mini-s"><small>${t('Received')}</small><b>${inrK(sum(sites, (x) => x.received))}</b></div><div class="mini-s"><small>${t('Used')}</small><b>${inrK(sum(sites, (x) => x.used))}</b></div><div class="mini-s g"><small>${t('Balance')}</small><b>${inrK(sum(sites, (x) => x.balance))}</b></div></div>
      <div class="card">${sectionHead('Site-wise')}<table class="tbl"><thead><tr><th>Site</th><th class="r">${t('Received')}</th><th class="r">${t('Used')}</th><th class="r">${t('Balance')}</th></tr></thead><tbody>${sites.map((x) => `<tr><td>${esc(x.pr.name)}</td><td class="r">${inrK(x.received)}</td><td class="r">${inrK(x.used)}</td><td class="r">${inr(x.balance)}</td></tr>`).join('')}</tbody></table></div>
      ${sectionHead('Transactions')}<div class="card list">${tx.slice(0, 40).map((x) => `<${x.go ? `button class="li" data-go="${x.go}"` : 'div class="li static"'}><span class="li-main"><b>${esc(x.label)}</b><span class="li-meta">${dFmt(x.date)} · ${esc(proj(x.pid).name)}${pendingTag(x.id)}</span></span><span class="li-amt ${x.amt > 0 ? 'pos' : ''}">${x.amt > 0 ? '+' : '−'}${inr(Math.abs(x.amt))}</span></${x.go ? 'button' : 'div'}>`).join('')}</div>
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
      const pid = ui.reportSite; const s = projectStats(pid); const p = s.p;
      body = `${sel('reportSite', siteOptions(false), pid, 'data-bind="reportSite" class="mini wide" aria-label="Site"')}
        <div class="card">${sectionHead(esc(p.name))}${kv([[t('Total Amount') + ' received', inr(s.received)], ['  of which client revenue', inr(s.revenue)], ['  of which partner loans', inr(s.investment)], [rng ? 'Cost in this range' : t('Cost to date'), inr(s.cost)], ['Cash paid out', inr(s.paid)], [t('Available'), inr(s.available), 'hl'], ['Supplier outstanding', inr(s.supDue)], [t('Wages due'), inr(s.wageDue)]])}</div>
        <div class="card">${sectionHead('Where the money went')}${SEED.categories.map((ct) => `<div class="bva"><div class="row between"><span>${catName(ct.id)}</span><b>${inr(s.costs[ct.id])}</b></div>${bar(pct(s.costs[ct.id], s.cost), ct.color, true)}</div>`).join('')}</div>
        <div class="card">${sectionHead('Contributions & utilization')}<table class="tbl"><thead><tr><th>Person</th><th class="r">${t('Received')}</th><th class="r">${t('Used')}</th><th class="r">${t('Balance')}</th></tr></thead><tbody>${projectPeople(pid).map((pr) => { const f = personFunds(pr.id, pid); return `<tr><td>${esc(pr.name)}</td><td class="r">${inrK(f.received)}</td><td class="r">${inrK(f.used)}</td><td class="r">${inr(f.balance)}</td></tr>`; }).join('')}</tbody></table></div>
        <div class="card">${sectionHead('Supplier outstanding')}<table class="tbl"><tbody>${db.suppliers.map((sp) => ({ sp, ...supplierStats(sp.id, pid) })).filter((x) => x.purchases).map((x) => `<tr><td>${esc(x.sp.name)}</td><td class="r ${x.due > 0 ? 'neg' : ''}">${inr(x.due)}</td></tr>`).join('')}</tbody></table></div>`;
    } else if (tab === 'expenses') {
      const pid = ui.expSite || null; const c = costs(pid);
      const months = rMonths(TODAY, TODAY) || monthsBetween(addDays(TODAY, -160).slice(0, 7), TODAY.slice(0, 7)).slice(-6);
      body = `${sel('expSite', siteOptions(true), ui.expSite, 'data-bind="expSite" class="mini wide" aria-label="Site"')}
        <div class="card donut-card">${donut(SEED.categories.map((ct) => ({ v: c[ct.id], color: ct.color })))}<ul class="legend">${SEED.categories.map((ct) => `<li><i style="background:${ct.color}"></i>${catName(ct.id)}<b>${pct(c[ct.id], c.total)}%</b></li>`).join('')}</ul></div>
        <div class="card">${kv(SEED.categories.map((ct) => [catName(ct.id), inr(c[ct.id])]).concat([[t('Total Expenses'), inr(c.total), 'tot']]))}<p class="muted small">${rangeLabel(rng)}</p></div>
        <div class="card">${sectionHead('Monthly cost')}${barChart(months.map((m) => ({ label: MONTHS[+m.slice(5) - 1], v: costs(pid, { from: m + '-01', to: m + '-31' }).total })))}</div>`;
    } else if (tab === 'pnl') {
      const pid = ui.pnlSite; const r = pnl(pid); const p = r.p;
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
      nav: 'more', html: `${topbar(t('More'), { backBtn: false })}<div class="body">
      <div class="card list">${it('#/materials', 'cart', t('Materials'), 'Receipts, quantities and rates', 'orange')}${it('#/workers', 'hardhat', t('Workers'), 'Attendance, wages and advances', 'purple')}
      ${it('#/suppliers', 'truck', t('Suppliers'), 'Purchases, payments and dues', 'green')}${it('#/people', 'users', t('Contributors'), 'Partners and clients', 'blue')}</div>
      <div class="card list">${it('#/funds', 'split', t('Fund Utilization'), 'Whose money paid for what', 'green')}${it('#/finance', 'pie', t('Financial Overview'), 'Money in and out by period', 'blue')}
      ${it('#/activity', 'clock', t('Recent Activity'), 'Every entry, newest first', 'orange')}${it('#/notifications', 'bell', t('Notifications'), `${notifications().length} alerts`, 'purple')}</div>
      <div class="card list">${it('#/settings', 'sliders', t('Settings'), 'Language, offline mode, sync', 'blue')}${it('#/credits', 'image', 'Photo credits', 'Sources and licences of the photos', 'green')}<button class="li" data-act="lock"><span class="li-ic tone-orange">${icon('lock', 20)}</span><span class="li-main"><b>${t('Lock app')}</b><span>Return to the PIN screen</span></span></button></div></div>`,
    };
  }
  const PHOTO_CREDITS = [
    ['Green Valley Homes', 'Kerala Style Home Construction at Vazhappally.jpg', 'RajeshUnuppally at Malayalam Wikipedia', 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0'],
    ['Lakeview Residency', 'Ishtika House Construction - Saradas.jpg', 'Rajesh Unuppally', 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0'],
    ['Sree Nilayam Villa', 'SARADAS CONSTRUCTION Vazhappally Foundation Work(02).jpg', 'RajeshUnuppally', 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0'],
    ['Hilltop Residence', 'Modern house in kerala.jpg', 'Kottakkalnet', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0'],
    ['Opening screen', 'L Vismaya - bungalow-02.jpg', 'ArchKarl', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0'],
    ['Plastering', 'Masons plastering the brick walk.jpg', 'రవిచంద్ర', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0'],
    ['Concrete mixing', 'Concrete mixture.JPG', 'Bhaskaranaidu', 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0'],
    ['Brick walls', 'Low Cost Apartment In Making 02653.JPG', 'Biswarup Ganguly', 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0'],
    ['Concrete mixer', 'Concrete Mixture at a construction site.jpg', 'iMahesh', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0'],
    ['Column footings', 'Thai House Rebar Work.JPG', 'Khaosaming', 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0'],
    ['Foundation beams', 'SARADAS CONSTRUCTION Vazhappally (03).jpg', 'RajeshUnuppally', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0'],
    ['Basement work', 'SARADAS CONSTRUCTION Vazhappally Basement Work.jpg', 'RajeshUnuppally at Malayalam Wikipedia', 'Public domain', ''],
    ['Footing trenches', 'Thai House Concrete Footing Trenches.JPG', 'Khaosaming', 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0'],
    ['Excavation', 'Excavation Foundation Building Doddegowdana Koppalu Aug24 A7CR 02275.jpg', 'Timothy A. Gonsalves', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0'],
    ['Finished house', 'New Home.jpg', 'Benjamin9003 at English Wikipedia', 'Public domain', ''],
    ['Entrance and gate', 'Padipura Saradas Vazhappally Changanassery.JPG', 'RajeshUnuppally', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0'],
    ['House nearing completion', 'Bhavan - panoramio.jpg', 'Dinesh K.M', 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0'],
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
    return { nav: 'more', html: `${topbar('Photo credits')}<div class="body"><p class="muted small">Site and material photos are from Wikimedia Commons, used under the licences shown. They were resized and cropped for this prototype. The sites, people and figures in the app are sample data; the photos show real places that are not these projects.</p><div class="card list">${PHOTO_CREDITS.map(row).join('')}</div></div>` };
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
    const all = activity(null, Infinity); let n = Math.min(ui.actLimit, all.length); while (n < all.length && all[n].date === all[n - 1].date) n++; // whole days, so the day totals are right
    return { nav: 'more', html: `${topbar(t('Recent Activity'))}<div class="body">${actDays(all.slice(0, n)).map((g) => `<div class="card list act-card">${actHead(g, true)}${g.items.map(actItem).join('')}</div>`).join('') || empty('No activity yet.')}
      ${n < all.length ? `<button class="btn ghost block" data-act="act-more">${t('Show more')}</button>` : ''}</div>` };
  }
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; });
  function vSettings() {
    const lang = window.I18N.getLang();
    return {
      nav: 'more', html: `${topbar(t('Settings'))}<div class="body">
      <div class="card">${sectionHead(t('Language'))}<div class="seg">${[['en', 'English'], ['ml', 'മലയാളം']].map(([v, l]) => `<button class="${lang === v ? 'on' : ''}" data-act="lang" data-v="${v}" aria-pressed="${lang === v}">${l}</button>`).join('')}</div></div>
      <div class="card">${sectionHead('Offline & sync')}
        <label class="switch-row"><span><b>${t('Work offline')}</b><small>Simulates no signal at site. New entries are kept on the phone and synced when you switch back.</small></span><input type="checkbox" class="switch" data-act="toggle-offline" ${overlay.prefs.offline ? 'checked' : ''}></label>
        <div class="sync-box">${isOnline() ? icon(overlay.pending.length ? 'cloud' : 'cloudCheck', 22) : icon('cloudOff', 22)}<div><b>${!isOnline() ? t('Offline') : syncing ? 'Syncing…' : overlay.pending.length ? `${overlay.pending.length} ${t('Pending sync')}` : t('All synced')}</b><small>${navigator.onLine ? 'Network available' : 'No network'}</small></div>
          <button class="mini-btn" data-act="sync-now" ${!isOnline() || !overlay.pending.length ? 'disabled' : ''}>${icon('refresh', 16)} ${t('Sync now')}</button></div>
        ${overlay.pending.length ? `<ul class="pend-list">${overlay.pending.map((b) => `<li>${icon('cloudOff', 14)} ${esc(b.label)}</li>`).join('')}</ul>` : ''}</div>
      <div class="card">${sectionHead('App')}
        <button class="li" data-act="install"><span class="li-ic tone-green">${icon('install', 20)}</span><span class="li-main"><b>${t('Install app')}</b><span>${installEvt ? 'Add ConstructFlow to your home screen' : 'Use your browser menu → Install app / Add to Home screen'}</span></span></button>
        <button class="li" data-act="reset"><span class="li-ic tone-orange">${icon('refresh', 20)}</span><span class="li-main"><b>${t('Reset demo data')}</b><span>Remove everything added in this browser</span></span></button></div>
      <div class="card">${kv([['Owner', 'Shijesh'], ['Data recorded up to', dFmt(TODAY)], ['Sites', db.projects.length], ['Workers', db.workers.length], ['Material receipts', db.materialReceipts.length], ['Payments', db.payments.length]])}
        <p class="muted small">Prototype with sample data for Kollam district sites. Amounts in Indian Rupees.</p></div></div>`,
    };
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
  function restoreDraft(f, key) {
    const d = drafts.get(key); if (!d || d.form !== f.dataset.form) return false;
    drafts.delete(key); fstate = d.fstate; if (fstate.funding) refreshFunding();
    for (const [n, v] of d.values) { const el = f.elements[n]; if (!el || !el.tagName) continue; if (el.type === 'checkbox') el.checked = v; else el.value = v; }
    if (f.attachment && f.attachment.value) { const pv = f.querySelector('.att-prev'); if (pv) { pv.src = f.attachment.value; pv.hidden = false; } }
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
    return { rows, avail, shortfall: Math.max(0, amount - avail), error: amount && !st.person ? 'Choose whose fund was used.' : '' };
  }
  const allocPreview = (a) => {
    const st = fstate.funding; if (a.error) return `<p class="err">${icon('alert', 14)} ${esc(a.error)}</p>`;
    if (!a.rows.length) return '';
    const n = esc(person(st.person).name);
    return a.shortfall ? `<p class="note">${icon('info', 14)} ${n} has ${inr(a.avail)} available on this site. The other <b>${inr(a.shortfall)}</b> is recorded as a loan from ${n} (own money).</p>`
      : `<p class="note ok">${icon('check', 14)} Paid from ${n}'s fund. ${inr(a.avail - a.rows[0].amount)} left after this.</p>`;
  };
  function initFunding(pid, amount, existing, except) {
    const people = projectPeople(pid);
    const best = people.slice().sort((a, b) => personFunds(b.id, pid, except).balance - personFunds(a.id, pid, except).balance)[0];
    fstate.funding = { pid, amount, except, person: best ? best.id : 'p1', paidBy: 'p1' };
    if (existing && existing.length) fstate.funding.person = existing.slice().sort((a, b) => b.amount - a.amount)[0].person;
  }
  function refreshFunding(full = true) {
    const wrap = document.querySelector('[data-funding]'); if (!wrap) return;
    if (full) wrap.innerHTML = fundingHtml(); else { const pv = wrap.querySelector('[data-fundprev]'); if (pv) pv.innerHTML = allocPreview(allocation()); }
  }
  function saveFunding(pay) {
    const st = fstate.funding; const a = allocation();
    if (a.shortfall) addRec('receipts', { id: newId('RC'), pid: pay.pid, person: st.person, date: pay.date, amount: a.shortfall, type: 'investment', mode: 'Cash', ref: 'Own money', note: 'Own money – covered a payment' });
    pay.funding = a.rows; pay.paidBy = st.paidBy;
  }

  function normPhone(v) {
    const all = String(v).replace(/\D/g, ''); const d = all.replace(/^(91|0)(?=\d{10}$)/, '');
    if (/^[6-9]\d{9}$/.test(d)) return d.slice(0, 5) + ' ' + d.slice(5);
    if (/^0\d{9,10}$/.test(all)) return String(v).trim();
    return null;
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
  const matOptions = (grp) => [['', `${t('Select a material')}…`]].concat(SEED.materials.filter((m) => !grp || m.group === grp).map((m) => [m.id, `${m.name} (${m.unit})`]));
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
    const others = SEED.categories.filter((ct) => !['transport', 'materials', 'labour'].includes(ct.id));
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
      ${field(`<span data-out="fromlbl">${loan ? t('Lent by') : t('Client')}</span>`, sel('person', rcPeople(type, pid), loan ? 'p1' : cl), `<a href="#/new/person">+ ${t('Add Person')}</a>`)}
      <div class="two">${field(t('Date'), inp('date', 'date', today(), `max="${TODAY}"`))}${field(t('Amount') + ' (₹)', inp('amount', 'number', '', 'min="1" step="1" inputmode="numeric" required'))}</div>
      <div class="two">${field(t('Payment mode'), sel('mode', MODES, 'Bank Transfer'))}${field('Reference / UTR', inp('ref', 'text', '', 'autocomplete="off"'))}</div>
      ${field(t('Notes'), `<textarea name="note" rows="3" maxlength="500"></textarea>`)}`);
  }
  function fSupplierPay(q) {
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
    const saved = id ? DOCS.list(id).length : 0;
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
      <details class="fs bud-fs"${id ? ' open' : ''}><summary>${t('Budget by category (optional)')}</summary><div class="sub-fs"><div class="cat-list" data-catlist>${SEED.categories.map((ct) => catField(ct, b)).join('')}</div><button type="button" class="add-cat" data-act="cat-add">${icon('plus', 18)} ${t('Add budget category')}</button><p class="hint" data-out="bsum"></p><button type="button" class="mini-btn" data-act="auto-split">Auto-split from budget</button><p class="hint">Categories left blank share the rest of the budget in typical Kerala house proportions.</p></div>
      </details>
      ${id ? `<fieldset class="fs"><legend>${t('Status')}</legend>${field(t('Status'), sel('status', [['active', t('On Going')], ['stopped', t('Stopped')], ['completed', t('Completed')]], p.status), 'Choose Stopped if work has halted: the site leaves the daily wages and Add Workers lists. Mark the site Completed when the work is handed over. Its final profit and loss is then shown.')}</fieldset>` : ''}`, id ? t('Save') : t('Create site'));
  }
  function fWorker(q = {}) {
    const fixed = proj(q.site); // opened from a site: the worker joins that site
    fstate = { kind: 'worker' };
    return formShell(t('Add Worker'), 'worker', `${field(t('Name') + ' *', inp('name', 'text', '', 'required autocomplete="off"'))}
      <div class="two">${field('Trade', sel('trade', ['Mason', 'Head Mason', 'Helper', 'Carpenter', 'Bar Bender', 'Painter', 'Tiles Worker', 'Plumber', 'Electrician'].map((x) => [x, x]), 'Helper'))}${field(t('Daily Wage') + ' (₹)', inp('wage', 'number', '900', 'min="1" inputmode="numeric" required'))}</div>
      <div class="two">${field('Phone', inp('phone', 'tel', '', 'inputmode="tel" pattern="[0-9 ]{10,12}"'))}${field('Home town', inp('from', 'text', ''))}</div>
      ${fixed ? `<div class="field"><span class="lbl">${t('Site')}</span><div class="fixed-site">${icon('sites', 16)}<b>${esc(fixed.name)}</b></div><input type="hidden" name="pid" value="${fixed.id}"></div>` : field('Assign to site', sel('pid', siteOptions(false, true), firstPid()))}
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
    const p = proj(q.site) || activeProjects()[0]; if (!p) return vNotFound();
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
    const shot = f.attachment.value; f.querySelector('[data-shot]').hidden = !shot; f.querySelector('[data-shot-add]').hidden = !!shot; if (shot) f.querySelector('.att-prev').src = shot;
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
        f.rate.value = m ? SEED.rateOn(m.id, f.date.value || TODAY) || '' : ''; f.dataset.rated = `${f.mat.value}|${f.date.value}`;
      }
      f.querySelector('[data-out="unit"]').textContent = m ? `(${m.unit})` : '';
      const qty = +f.qty.value || 0; const rate = +f.rate.value || 0; const calc = Math.round(qty * rate);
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
      const st = projectStats(f.pid.value); const amt = +f.amount.value || 0; const pf = f.querySelector('[data-out="pfund"]');
      if (pf) pf.innerHTML = `${icon('wallet', 14)} Paid from the common project fund: ${inr(st.available)} available${amt > st.available ? ` <b class="neg">(short by ${inr(amt - st.available)})</b>` : amt ? `, ${inr(st.available - amt)} after this` : ''}.`;
    },
    'supplier-payment'(f, el) {
      if (el && (el.name === 'sid' || el.name === 'pid')) {
        if (el.name === 'sid') { const best = db.projects.map((p) => ({ p, due: supplierStats(f.sid.value, p.id).due })).sort((a, b) => b.due - a.due)[0]; if (best && best.due > 0) f.pid.value = best.p.id; }
        const due = Math.max(0, supplierStats(f.sid.value, f.pid.value).due);
        f.querySelector('[data-out="due"]').innerHTML = `${t('Outstanding')}: <b>${inr(due)}</b>`; f.amount.value = due || '';
        initFunding(f.pid.value, due); refreshFunding(); return;
      }
      fstate.funding.amount = +f.amount.value || 0; refreshFunding(false);
    },
    'worker-payment'(f, el) {
      if (el && el.name === 'wid') { const cs = currentSite(f.wid.value); if (cs) f.pid.value = cs; }
      if (el && (el.name === 'wid' || el.name === 'pid')) {
        const l = workerLedger(f.wid.value, f.pid.value);
        f.querySelector('[data-out="wl"]').innerHTML = wlBox(f.wid.value, f.pid.value);
        if (f.kind.value === 'salary') f.amount.value = Math.max(0, l.due) || '';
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
      const b = sum(SEED.categories, (ct) => +f['b_' + ct.id].value || 0); const tot = +f.budget.value || 0;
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
      f.person.value = opts.some(([id]) => id === keep) && !v ? keep : (loan ? 'p1' : (proj(f.pid.value).client || (opts[0] || [''])[0]));
    },
    'worker-payment'(f, v) { f.kind.value = v; const l = workerLedger(f.wid.value, f.pid.value); f.amount.value = v === 'salary' ? Math.max(0, l.due) || '' : ''; f.desc.value = v === 'salary' ? `Wages up to ${dFmt(TODAY)}` : ''; f.querySelector('[data-recover]').hidden = !(v === 'salary' && l.advBal > 0); fstate.funding.amount = +f.amount.value || 0; refreshFunding(false); },
  };

  function formError(f, msg) { const e = f.querySelector('.form-err'); e.innerHTML = msg ? `${icon('alert', 16)} ${esc(msg)}` : ''; if (msg) e.scrollIntoView({ block: 'center', behavior: 'smooth' }); return !msg; }
  function required(f, names) { for (const n of names) { const el = f[n]; if (!el || !String(el.value).trim()) { el && el.focus(); return `Please fill in: ${(el && el.closest('.field')?.querySelector('.lbl')?.textContent) || n}`; } } return ''; }
  const done = (msg) => { toast(isOnline() ? msg : msg + ' · saved offline'); setTimeout(back, 120); };

  const FORM_SUBMIT = {
    material(f) {
      const err = required(f, ['pid', 'mat']); if (err) return formError(f, err);
      const qty = +f.qty.value || 0; const m = mat(f.mat.value); const amount = Math.round(+f.amount.value || 0);
      if (qty < 0 || +f.rate.value < 0) return formError(f, 'Quantity and rate cannot be below zero.');
      if (amount <= 0) return formError(f, 'Enter the total amount, or the quantity and rate.');
      const rate = qty ? +f.rate.value || Math.round((amount / qty) * 100) / 100 : 0; const paid = f.paid.value === 'yes';
      if (paid) { fstate.funding.amount = amount; const a = allocation(); if (a.error) return formError(f, a.error); }
      const rec = addRec('materialReceipts', { id: newId('MR'), pid: f.pid.value, sid: f.sid.value || NO_SUP.id, date: f.date.value || today(), invoice: f.invoice.value.trim(), vehicle: f.vehicle.value.trim().toUpperCase(), items: [{ mat: m.id, qty, unit: m.unit, rate, amount }], amount, attachment: f.attachment.value || undefined });
      if (paid) { const pay = { id: newId('PY'), pid: rec.pid, date: rec.date, amount, kind: 'supplier', cat: 'materials', sid: rec.sid, rid: rec.id, desc: rec.sid === NO_SUP.id ? `Payment for ${m.short}` : `Payment to ${supplier(rec.sid).name} – ${rec.invoice || m.short}`, mode: f.mode.value }; saveFunding(pay); addRec('payments', pay); }
      if (ui.matSite && ui.matSite !== rec.pid) ui.matSite = rec.pid; // show the new entry in the list
      Object.assign(ui, { matGroup: 'All', matPick: '', matQuery: '', matSearch: false });
      commit(`Material – ${m.short}${qty ? ' ' + qtyFmt(qty, m.unit) : ''}, ${proj(rec.pid).name}`); done('Material saved');
    },
    expense(f) {
      const tr = f.cat.value === 'transport';
      const err = required(f, tr ? ['pid', 'vehicle', 'date', 'amount', 'paidTo'] : ['pid', 'desc', 'date', 'amount']); if (err) return formError(f, err);
      if (!(+f.amount.value > 0)) return formError(f, 'Enter the amount paid.');
      const notes = f.notes.value.trim(); const vehicle = tr ? f.vehicle.value.trim() : '';
      const desc = tr ? `${vehicle} – ${(notes.split('\n')[0] || 'hire').slice(0, 70)}` : f.desc.value.trim();
      const pay = { id: newId('PY'), pid: f.pid.value, date: f.date.value, amount: Math.round(+f.amount.value), kind: 'expense', cat: f.cat.value, desc, mode: f.mode.value, attachment: f.attachment.value || undefined,
        vehicle: vehicle || undefined, paidTo: f.paidTo.value.trim() || undefined, paidToInfo: (tr && f.paidToInfo.value.trim()) || undefined, notes: notes || undefined };
      pay.common = true; addRec('payments', pay); commit(`Expense – ${pay.desc} ${inr(pay.amount)}`); done('Expense saved');
    },
    receipt(f) {
      const err = required(f, ['pid', 'person', 'date', 'amount']); if (err) return formError(f, err);
      const loan = f.type.value !== 'revenue';
      const r = addRec('receipts', { id: newId('RC'), pid: f.pid.value, person: f.person.value, date: f.date.value, amount: Math.round(+f.amount.value), type: f.type.value, mode: f.mode.value, ref: f.ref.value.trim(), note: f.note.value.trim() || (loan ? 'Own money / loan' : 'Client payment') });
      if (loan) { ui.fundsTabPid = r.pid; ui.fundsTab = 'loans'; } // back on the site, show the loan just added
      commit(`Funds received – ${person(r.person).name} ${inr(r.amount)}`); done('Funds recorded');
    },
    'supplier-payment'(f) {
      const err = required(f, ['sid', 'pid', 'date', 'amount']); if (err) return formError(f, err);
      fstate.funding.amount = Math.round(+f.amount.value); const a = allocation(); if (a.error) return formError(f, a.error);
      const pay = { id: newId('PY'), pid: f.pid.value, date: f.date.value, amount: Math.round(+f.amount.value), kind: 'supplier', cat: 'materials', sid: f.sid.value, desc: `Payment to ${supplier(f.sid.value).name}`, mode: f.mode.value, ref: f.ref.value.trim() };
      saveFunding(pay); addRec('payments', pay); commit(`Supplier payment – ${supplier(pay.sid).name} ${inr(pay.amount)}`); done('Payment saved');
    },
    'worker-payment'(f) {
      const err = required(f, ['wid', 'pid', 'date']); if (err) return formError(f, err);
      const amount = Math.round(+f.amount.value || 0); const rec = Math.round(+(f.recover && !f.querySelector('[data-recover]').hidden ? f.recover.value : 0) || 0);
      const l = workerLedger(f.wid.value, f.pid.value);
      if (!amount && !rec) return formError(f, 'Enter an amount.');
      if (rec > l.advBal) return formError(f, `Advance balance is only ${inr(l.advBal)}.`);
      if (f.kind.value === 'salary' && amount + rec > Math.max(0, l.due)) return formError(f, `Wages due are ${inr(l.due)}. Pay the rest as an advance.`);
      if (amount) { fstate.funding.amount = amount; const a = allocation(); if (a.error) return formError(f, a.error); }
      if (amount) { const pay = { id: newId('PY'), pid: f.pid.value, date: f.date.value, amount, kind: f.kind.value, cat: 'labour', wid: f.wid.value, desc: f.desc.value.trim() || (f.kind.value === 'advance' ? 'Advance' : 'Wages'), mode: f.mode.value }; saveFunding(pay); addRec('payments', pay); }
      if (rec) addRec('adjustments', { id: newId('AD'), pid: f.pid.value, wid: f.wid.value, date: f.date.value, amount: rec, kind: 'recovery', desc: 'Advance recovered from wages' });
      commit(`${f.kind.value === 'advance' ? 'Advance' : 'Wages'} – ${worker(f.wid.value).name} ${inr(amount)}`); done('Payment saved');
    },
    site(f) {
      const err = required(f, ['name', 'location', 'area', 'start', 'expectedEnd', 'budget', 'client', 'cphone']); if (err) return formError(f, err.replace('Client *', 'Client: choose one or tap +'));
      if (!(+f.area.value >= 1)) return formError(f, 'Enter the area in sq ft (a whole number above 0).');
      if (f.expectedEnd.value < f.start.value) return formError(f, 'Expected end date must be after the start date.');
      if (!(+f.budget.value >= 1)) return formError(f, 'Enter the total project budget in rupees.');
      const pct = +f.progress.value; if (!(pct >= 0 && pct <= 100)) return formError(f, 'Work completed must be between 0 and 100%.');
      const phone = normPhone(f.cphone.value); if (!phone) return formError(f, PHONE_ERR);
      const dupe = db.projects.find((x) => x.id !== fstate.id && x.name.trim().toLowerCase() === f.name.value.trim().toLowerCase());
      if (dupe) return formError(f, `A site called “${dupe.name}” already exists.`);
      if ((fstate.docs || []).some((d) => !d.res && !d.err)) return formError(f, 'Wait a moment: photos are still being compressed.');
      const c = person(f.client.value); const cinfo = { phone, address: f.caddress.value.trim(), notes: f.cnotes.value.trim() };
      if (c.phone !== cinfo.phone || (c.address || c.place || '') !== cinfo.address || (c.notes || '') !== cinfo.notes) editRec('people', c.id, cinfo);
      const budget = Math.round(+f.budget.value); const bud = {};
      const blank = [];
      for (const ct of SEED.categories) { const raw = f['b_' + ct.id].value; bud[ct.id] = Math.round(+raw || 0); if (raw === '' && ct.share) blank.push(ct); }
      // categories left blank share whatever the filled-in ones have not used, in the usual proportions
      const rest = budget - sum(Object.values(bud)); const shares = sum(blank, (ct) => ct.share);
      if (rest > 0 && shares) { let left = rest; blank.forEach((ct, i) => { const v = i === blank.length - 1 ? left : Math.round((rest * ct.share) / shares / 1000) * 1000; bud[ct.id] = v; left -= v; }); }
      const fields = { name: f.name.value.trim(), location: f.location.value.trim(), desc: f.desc.value.trim(), area: Math.round(+f.area.value || 0), client: c.id, start: f.start.value, expectedEnd: f.expectedEnd.value, budget, progress: Math.round(pct) };
      const editing = fstate.id; const pid = editing || newId('P');
      const docs = (fstate.docs || []).filter((d) => d.res).map((d) => docRecord(pid, d));
      docs.forEach((d) => touched.push(d.id));
      const nd = docs.length ? ` (${docs.length} ${docs.length === 1 ? 'document' : 'documents'})` : '';
      if (editing) {
        fields.status = f.status.value; fields.actualEnd = fields.status === 'completed' ? (proj(editing).actualEnd || TODAY) : null; if (fields.status === 'completed') fields.progress = 100;
        editRec('projects', editing, fields); overlay.edit.projectBudgets ||= {}; overlay.edit.projectBudgets[editing] = bud;
        commit(`Site updated – ${fields.name}${nd}`);
      } else {
        addRec('projects', { id: pid, ...fields, actualEnd: null, status: 'active', hue: overlay.seq % 4 });
        overlay.edit.projectBudgets ||= {}; overlay.edit.projectBudgets[pid] = bud; commit(`New site – ${fields.name}${nd}`);
      }
      const btn = f.querySelector('[type="submit"]'); btn.disabled = true; btn.textContent = 'Saving…';
      Promise.all(docs.map((d) => DOCS.put(d))).catch((e) => toast(`Documents not saved: ${e.message}`)).then(() => {
        const msg = (editing ? 'Site updated' : 'Site added') + (docs.length ? ` with ${docs.length} ${docs.length === 1 ? 'document' : 'documents'}` : '');
        fstate.docs = []; toast(isOnline() ? msg : msg + ' · saved offline');
        if (editing) setTimeout(back, 120); else replaceTo(`#/site/${pid}${docs.length ? '/docs' : ''}`);
      });
    },
    worker(f) {
      const err = required(f, ['name', 'wage']); if (err) return formError(f, err);
      const w = addRec('workers', { id: newId('W'), name: f.name.value.trim(), trade: f.trade.value, wage: Math.round(+f.wage.value), phone: f.phone.value.trim(), joined: TODAY, from: f.from.value.trim(), ...(f.photo.value ? { photo: f.photo.value } : {}) });
      addRec('assignments', { id: newId('AS'), wid: w.id, pid: f.pid.value, from: TODAY, to: null });
      commit(`New worker – ${w.name}`); done('Worker added');
    },
    supplier(f) {
      const err = required(f, ['name', 'phone', 'address']); if (err) return formError(f, err);
      const phone = normPhone(f.phone.value); if (!phone) return formError(f, PHONE_ERR);
      if (db.suppliers.some((x) => x.name.trim().toLowerCase() === f.name.value.trim().toLowerCase())) return formError(f, 'A supplier with this name already exists.');
      const g = f.gstin.value.trim().toUpperCase(); if (g && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return formError(f, 'GSTIN format looks wrong (e.g. 32ABCDE1234F1Z5).');
      const s = addRec('suppliers', { id: newId('S'), name: f.name.value.trim(), contact: f.contact.value.trim(), phone, address: f.address.value.trim(), gstin: g, deals: f.deals.value.trim(), code: 'NEW' });
      commit(`New supplier – ${s.name}`);
      if (route().q.return && drafts.has(returnHash)) { pendingPick = { hash: returnHash, field: 'sid', value: s.id }; toast(`${s.name} added and selected`); if (depth > 0) back(); else replaceTo(returnHash); return; }
      done('Supplier added');
    },
    person(f) {
      const err = required(f, ['name']); if (err) return formError(f, err);
      const p = addRec('people', { id: newId('PP'), name: f.name.value.trim(), role: f.role.value, phone: f.phone.value.trim(), place: f.place.value.trim() });
      commit(`New person – ${p.name}`); done('Person added');
    },
    // one payment for the day, plus a row for each worker who worked
    wages(f) {
      const { pid, date } = fstate; if (!f.total) return formError(f, 'Add workers to this site first.');
      const on = [...f.querySelectorAll('[name="ww"]:checked')].map((b) => b.value); const amount = Math.round(+f.total.value || 0);
      if (!on.length) return formError(f, 'Select the workers who worked on this day.');
      const part = (id) => (f.each.checked ? Math.round(+f['a_' + id].value || 0) : 0);
      if (on.some((id) => part(id) < 0)) return formError(f, 'An amount cannot be below zero.');
      if (!(amount > 0)) return formError(f, 'Enter the total wages paid.');
      const add = sum(on, part); if (add > amount) return formError(f, `The amounts for each worker add up to ${inr(add)}, more than the total.`);
      const ex = dayEntry(pid, date); const desc = `Daily wages – ${on.length} worker${on.length === 1 ? '' : 's'}`; const id = ex ? ex.id : newId('PY'); const attachment = f.attachment.value;
      if (ex) editRec('payments', id, { amount, mode: f.mode.value, desc, attachment }); else addRec('payments', { id, pid, date, amount, kind: 'wages', cat: 'labour', desc, mode: f.mode.value, common: true, attachment });
      for (const a of ex ? dayCrew(ex) : []) if (!on.includes(a.wid)) editRec('attendance', a.id, { gone: true });
      for (const wid of on) { const a = attOn(wid, pid, date); const v = { status: a && a.day ? a.status : 'present', wage: 0, amt: part(wid), day: id }; if (a) editRec('attendance', a.id, v); else addRec('attendance', { id: newId('AT'), pid, wid, date, ...v }); }
      ui.wgKeep = null; commit(`Wages – ${proj(pid).name}, ${dFmt(date)} (${on.length} workers, ${inr(amount)})`); done('Wages saved');
    },
  };

  function editAllocation(id) {
    const p = db.payments.find((x) => x.id === id); if (!p) return;
    fstate = { kind: 'alloc', id }; initFunding(p.pid, p.amount, p.funding, p.id); fstate.funding.paidBy = p.paidBy || 'p1';
    openSheet(`<form data-form="alloc" class="form"><p class="muted">${inr(p.amount)} · ${esc(p.desc || '')} · ${dFmt(p.date)}</p><div data-funding>${fundingHtml()}</div><div class="form-err" role="alert"></div><button class="btn primary block" type="submit">${t('Save')}</button></form>`, { title: t('Expense Allocation') });
  }
  FORM_SUBMIT.alloc = (f) => {
    const a = allocation(); if (a.error) return formError(f, a.error);
    const p = db.payments.find((x) => x.id === fstate.id);
    const pay = { ...p }; saveFunding(pay);
    editRec('payments', p.id, { funding: pay.funding, paidBy: pay.paidBy }); commit(`Allocation updated – ${inr(p.amount)} on ${dFmt(p.date)}`);
    closeSheet(); ui.fundsPay = p.id; render({ keepScroll: true });
    const ok = document.getElementById('alloc-ok'); if (ok) ok.innerHTML = `<div class="ok-banner">${icon('check', 20)} ${t('Allocation Updated Successfully')}</div>`;
    toast(t('Allocation Updated Successfully'));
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
      R.sections.push({ name: 'Budget vs actual', cols: ['Category', 'Budget', 'Actual', 'Variance', 'Used %'], rows: SEED.categories.map((ct) => [ct.en, b[ct.id] || 0, s.costs[ct.id], (b[ct.id] || 0) - s.costs[ct.id], pct(s.costs[ct.id], b[ct.id] || 0)]), total: ['Total', p.budget, s.cost, p.budget - s.cost, pct(s.cost, p.budget)] });
      R.sections.push({ name: 'Contributions', cols: ['Person', 'Role', 'Received', 'Used', 'Balance'], rows: projectPeople(pid).map((pr) => { const f = personFunds(pr.id, pid); return [pr.name, pr.role, f.received, f.used, f.balance]; }) });
      R.sections.push({ name: 'Supplier outstanding', cols: ['Supplier', 'Purchases', 'Paid', 'Outstanding'], rows: db.suppliers.map((sp) => ({ sp, ...supplierStats(sp.id, pid) })).filter((x) => x.purchases).map((x) => [x.sp.name, x.purchases, x.paid, x.due]) });
      if (kind === 'site') {
        const by = {}; for (const m of byP('materialReceipts', pid)) for (const it of m.items) { (by[it.mat] ||= [0, 0, it.unit]); by[it.mat][0] += it.qty; by[it.mat][1] += it.amount; }
        R.sections.push({ name: 'Materials summary', cols: ['Material', 'Quantity', 'Unit', 'Amount'], rows: Object.entries(by).map(([k, v]) => [mat(k).name, v[0], v[2], v[1]]) });
        R.sections.push({ name: 'Material receipts', cols: ['Date', 'Invoice', 'Supplier', 'Material', 'Qty', 'Unit', 'Rate', 'Amount'], rows: byP('materialReceipts', pid).map((m) => [dFmt(m.date), m.invoice, supplier(m.sid).name, mat(m.items[0].mat).name, m.items[0].qty, m.items[0].unit, m.items[0].rate, m.amount]) });
        R.sections.push({ name: 'Payments', cols: ['Date', 'Type', 'Category', 'Details', 'Mode', 'Paid by', 'Funded by', 'Amount'], rows: byP('payments', pid).map((x) => [dFmt(x.date), x.kind, cat(x.cat).en, x.kind === 'supplier' ? supplier(x.sid).name : x.wid ? `${worker(x.wid).name} – ${x.desc}` : x.desc, x.mode, person(x.paidBy).name, (x.funding || []).map((f) => `${person(f.person).name} ${f.amount}`).join('; '), x.amount]) });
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
      R.sections.push({ name: 'All sites', cols: ['Site', 'Category', 'Budget', 'Actual', 'Variance', 'Used %'], rows: db.projects.flatMap((p) => SEED.categories.map((ct) => { const b = (db.projectBudgets[p.id] || {})[ct.id] || 0; const a = costs(p.id)[ct.id]; return [p.name, ct.en, b, a, b - a, pct(a, b)]; })) });
      R.sections.push({ name: 'Budget use by site', cols: ['Site', 'Budget', 'Cost to date', 'Used %', 'Remaining'], rows: db.projects.map((p) => { const s = projectStats(p.id); return [p.name, p.budget, s.cost, s.used, s.remaining]; }) });
    } else if (kind === 'expenses') {
      const pr = { cur: null }; const pid = ui.expSite || null; const c = costs(pid);
      R.title = `Expense Report – ${pid ? proj(pid).name : 'All sites'}`;
      R.sections.push({ name: 'By category', cols: ['Category', 'Amount'], rows: SEED.categories.map((ct) => [ct.en, c[ct.id]]), total: ['Total', c.total] });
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
  function exportXlsx(R) {
    const sheets = [{ name: 'Summary', rows: [[{ v: R.title, bold: true }], [R.sub], [], ...R.summary.map(([k, v]) => [k, v])], widths: [34, 40] }];
    for (const s of R.sections) {
      const rows = [s.cols, ...s.rows]; if (s.total) rows.push(s.total.map((v) => ({ v, bold: true })));
      sheets.push({ name: s.name, rows, boldRows: [0], widths: s.cols.map((c, i) => Math.max(10, Math.min(42, Math.max(c.length, ...s.rows.slice(0, 50).map((r) => String(r[i] ?? '').length)) + 2))) });
    }
    const blob = window.buildXlsx(sheets);
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = R.title.replace(/[^\w\- ]+/g, '').replace(/\s+/g, '_') + '.xlsx';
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
    'wages-del': (el) => { const p = db.payments.find((x) => x.id === el.dataset.id); openSheet(`<p>Delete the wages of ${inr(p.amount)} for ${esc(proj(p.pid).name)} on ${dFmt(p.date)}? This cannot be undone.</p><div class="two"><button class="btn ghost" data-act="close-sheet">${t('Cancel')}</button><button class="btn danger" data-act="wages-del-yes" data-id="${p.id}">${t('Delete')}</button></div>`, { title: 'Delete wages' }); },
    'wages-del-yes': (el) => { const p = db.payments.find((x) => x.id === el.dataset.id); for (const a of dayCrew(p)) editRec('attendance', a.id, { gone: true }); editRec('payments', p.id, { gone: true }); ui.wgKeep = null; commit(`Wages deleted – ${proj(p.pid).name}, ${dFmt(p.date)}`); closeSheet(); toast('Wages deleted'); fstate.dirty = false; render({ force: true }); },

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
    'amt-auto': (el) => { fstate.amtManual = false; FORM_UPDATE.material(el.closest('form')); },
    'doc-draft-del': (el) => { fstate.docs.splice(+el.dataset.i, 1); refreshDocDraft(); },
    'doc-open': (el) => openViewer(el.dataset.id),
    'viewer-close': () => closeViewer(),
    'photo-open': (el) => openPhotos(sitePhotos(proj(el.dataset.pid)), +el.dataset.i),
    'photo-close': () => closePhotos(),
    'photo-step': (el) => stepPhoto(+el.dataset.v),
    'photo-zoom': (el) => zoomPhoto(+el.dataset.v),
    'bill-open': (el) => { const r = db.materialReceipts.find((x) => x.id === el.dataset.id); openPhotos([{ src: r.attachment, name: `${mat(r.items[0].mat).short} – ${t('Bill')}`, meta: dFmt(r.date) }]); },
    'pay-shot': (el) => { const p = db.payments.find((x) => x.id === el.dataset.id); openPhotos([{ src: p.attachment, name: p.kind === 'wages' ? t('GPay screenshot') : t('Bill'), meta: `${inr(p.amount)} · ${dFmt(p.date)}` }]); },
    'shot-view': (el) => openPhotos([{ src: el.closest('form').attachment.value, name: t('GPay screenshot'), meta: dFmt(fstate.date) }]),
    'shot-del': (el) => { el.closest('form').attachment.value = ''; wagesSummary(el); },
    'photo-del': (el) => openSheet(`<p>Delete this photo from ${esc(proj(DOCS.get(el.dataset.id).pid).name)}? This cannot be undone.</p><div class="two"><button class="btn ghost" data-act="close-sheet">${t('Cancel')}</button><button class="btn danger" data-act="photo-del-yes" data-id="${el.dataset.id}">${t('Delete')}</button></div>`, { title: 'Delete photo' }),
    'photo-del-yes': async (el) => { const { id } = el.dataset; await DOCS.remove(id); touched.push(id); commit('Photo deleted'); closeSheet(); closePhotos(); toast('Photo deleted'); render({ keepScroll: true }); },
    'viewer-zoom': (el) => el.closest('.vw-body').classList.toggle('zoom'),
    'doc-dl': (el) => { const d = DOCS.get(el.dataset.id); saveBlob(d.blob, docFile(d)); },
    'doc-pdf': (el) => { const d = DOCS.get(el.dataset.id); docsPdf([d], `${proj(d.pid).name} ${d.name}`); },
    'doc-print': (el) => docsPrint([DOCS.get(el.dataset.id)]),
    'doc-share': async (el) => {
      const d = DOCS.get(el.dataset.id); const file = new File([d.blob], docFile(d), { type: d.mime });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: d.name }); } catch (e) { /* cancelled */ } } else { saveBlob(d.blob, docFile(d)); toast('Sharing is not available here, so the file was downloaded'); }
    },
    'doc-del': (el) => { const d = DOCS.get(el.dataset.id); openSheet(`<p>Delete <b>${esc(d.name)}</b> from ${esc(proj(d.pid).name)}? It is removed from this phone and from the server at the next sync.</p><div class="two"><button class="btn ghost" data-act="close-sheet">${t('Cancel')}</button><button class="btn danger" data-act="doc-del-yes" data-id="${d.id}">${t('Delete')}</button></div>`, { title: 'Delete document' }); },
    'doc-del-yes': async (el) => { const d = DOCS.get(el.dataset.id); await DOCS.remove(d.id); touched.push(d.id); commit(`Document deleted – ${d.name}`); closeSheet(); closeViewer(); toast('Document deleted'); render({ keepScroll: true }); },
    'docs-pdf': (el) => { const p = proj(el.dataset.pid); docsPdf(DOCS.list(p.id), `${p.name} documents`); },
    'docs-print': (el) => docsPrint(DOCS.list(el.dataset.pid)),
    pin: (el) => { if (pin.length >= 4) return; pin += el.dataset.d; document.querySelectorAll('.pin-dots i').forEach((d, i) => d.classList.toggle('on', i < pin.length)); if (pin.length === 4) setTimeout(unlock, 180); },
    'pin-del': () => { pin = pin.slice(0, -1); document.querySelectorAll('.pin-dots i').forEach((d, i) => d.classList.toggle('on', i < pin.length)); },
    'pin-bio': () => unlock(),
    lock: () => { sessionStorage.removeItem('cf-unlocked'); depth = 0; replaceTo('#/login'); },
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
      <button class="li" data-act="export" data-r="site" data-site="${id}"><span class="li-ic tone-green">${icon('download', 20)}</span><span class="li-main"><b>Site financial report</b><span>${SHOW_EXCEL ? 'Excel or PDF' : 'PDF'}</span></span></button>
      <button class="li" data-act="export" data-r="pnl" data-site="${id}"><span class="li-ic tone-orange">${icon('trophy', 20)}</span><span class="li-main"><b>Profit & Loss statement</b><span>${SHOW_EXCEL ? 'Excel or PDF' : 'PDF'}</span></span></button></div>`, { title: proj(id).name }); },
    export: (el) => exportChooser(el.dataset.r, { site: el.dataset.site, id: el.dataset.id }),
    'export-x': (el) => exportXlsx(rangedDef(el.dataset.r, {})),
    'export-p': (el) => exportPdf(rangedDef(el.dataset.r, {})),
    'export-tab': () => { const tab = ui.reportTab; if (tab === 'site') exportChooser('site', { site: ui.reportSite, rng: 1 }); else if (tab === 'pnl') exportChooser('pnl', { site: ui.pnlSite, rng: 1 }); else exportChooser('expenses', { rng: 1 }); },
    'do-export': (el) => { const opt = { site: el.dataset.site, id: el.dataset.id }; const R = el.dataset.rng ? rangedDef(el.dataset.r, opt) : reportDef(el.dataset.r, opt); closeSheet(); if (el.dataset.f === 'x') exportXlsx(R); else exportPdf(R); },
    lang: (el) => { overlay.prefs.lang = el.dataset.v; saveOverlay(); window.I18N.setLang(el.dataset.v); render({ keepScroll: true }); },
    'toggle-offline': (el) => { overlay.prefs.offline = el.checked; saveOverlay(); toast(el.checked ? 'Working offline: new entries are kept on this device' : 'Back online'); render({ keepScroll: true }); scheduleSync(); },
    'sync-now': () => doSync(),
    install: async () => { if (installEvt) { installEvt.prompt(); await installEvt.userChoice; installEvt = null; render({ keepScroll: true }); } else toast('Open your browser menu and choose “Install app” or “Add to Home screen”.'); },
    reset: () => openSheet(`<p>This removes every entry added in this browser and restores the sample data. It cannot be undone.</p><div class="two"><button class="btn ghost" data-act="close-sheet">${t('Cancel')}</button><button class="btn danger" data-act="reset-yes">Reset</button></div>`, { title: t('Reset demo data') }),
    'reset-yes': () => { const prefs = overlay.prefs; overlay = freshOverlay(); overlay.prefs = prefs; saveOverlay(); DOCS.clear(); buildDb(); closeSheet(); toast('Demo data restored'); render(); },
    radio: (el) => { const f = el.closest('form'); const g = el.closest('[data-radio]'); g.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === el)); FORM_RADIO[f.dataset.form] && FORM_RADIO[f.dataset.form](f, el.dataset.v); },
    'auto-split': (el) => { const f = el.closest('form'); const b = +f.budget.value || 0; for (const ct of SEED.categories) f['b_' + ct.id].value = Math.round(b * ct.share); FORM_UPDATE.site(f); },
  };

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-go],[data-act]'); if (!el || !app.contains(el) && !el.closest('.side')) return;
    if (el.tagName === 'INPUT' && el.type === 'checkbox' && el.dataset.act) return; // handled on change
    if (el.dataset.go) {
      e.preventDefault(); closeSheet();
      // reviewer shortcuts in the side panel skip the PIN screen
      if (el.closest('.side') && !/splash|login/.test(el.dataset.go)) sessionStorage.setItem('cf-unlocked', '1');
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
    formError(f, '');
  }
  document.addEventListener('submit', (e) => {
    const f = e.target; if (!f.dataset.form) return; e.preventDefault();
    const fn = FORM_SUBMIT[f.dataset.form]; if (fn) fn(f);
  });
  for (const ev of ['input', 'change']) document.addEventListener(ev, (e) => { if (e.target.closest && e.target.closest('form[data-sheet="pool"]')) poolSummary(); });
  document.addEventListener('submit', (e) => { const f = e.target; if (!f.dataset.sheet) return; e.preventDefault(); SHEET_SUBMIT[f.dataset.sheet](f); });
  const SHEET_SUBMIT = {
    pool(f) {
      const pid = f.pid.value; const ids = [...f.querySelectorAll('[name="pw"]:checked')].map((x) => x.value);
      if (!ids.length) return formError(f, 'Select at least one worker to add to this site.');
      const yday = addDays(TODAY, -1);
      for (const wid of ids) {
        for (const a of db.assignments.filter((x) => x.wid === wid && x.pid !== pid && x.from <= TODAY && (!x.to || x.to >= TODAY))) editRec('assignments', a.id, { to: a.from > yday ? a.from : yday });
        addRec('assignments', { id: newId('AS'), wid, pid, from: TODAY, to: null });
      }
      commit(`Workers added – ${proj(pid).name} (${ids.length})`); if (app.querySelector('form[data-form="wages"]')) keepWages(); closeSheet(); render({ keepScroll: true, force: true });
      toast(ids.length === 1 ? `${worker(ids[0]).name} added to ${proj(pid).name}` : `${ids.length} workers added to ${proj(pid).name}`);
    },
    client(f) {
      const err = required(f, ['cname', 'cphone']); if (err) return formError(f, err);
      const phone = normPhone(f.cphone.value); if (!phone) return formError(f, PHONE_ERR);
      const name = f.cname.value.trim(); const ex = db.people.find((x) => x.name.trim().toLowerCase() === name.toLowerCase());
      if (ex && ex.role === 'Client') return formError(f, `${ex.name} is already a client. Pick them from the list.`);
      const info = { phone, address: f.caddr.value.trim(), notes: f.cnotes2.value.trim() };
      let c;
      if (ex) { editRec('people', ex.id, Object.fromEntries(Object.entries(info).filter(([, v]) => v))); commit(`Client details – ${ex.name}`); c = person(ex.id); } // a partner can also be a client
      else { c = addRec('people', { id: newId('C'), name, role: 'Client', ...info, place: f.caddr.value.split(',').slice(-2, -1)[0]?.trim() || '' }); commit(`New client – ${c.name}`); }
      closeSheet();
      const sf = document.querySelector('form[data-form="site"]');
      if (sf) {
        if (![...sf.client.options].some((o) => o.value === c.id)) sf.client.add(new Option(c.name, c.id)); sf.client.value = c.id; fstate.client = c.id;
        sf.cphone.value = c.phone; sf.caddress.value = c.address; sf.cnotes.value = c.notes; FORM_UPDATE.site(sf);
        sf.client.classList.add('flash'); setTimeout(() => sf.client.classList.remove('flash'), 1600);
      }
      toast(`${c.name} added and selected`);
    },
    mat(f) {
      const err = required(f, ['mname']); if (err) return formError(f, err);
      const name = f.mname.value.trim().replace(/\s+/g, ' '); const rate = Math.round((+f.mrate.value || 0) * 100) / 100;
      if (rate < 0) return formError(f, 'The rate cannot be below zero.');
      if (SEED.materials.some((m) => m.name.toLowerCase() === name.toLowerCase() || m.short.toLowerCase() === name.toLowerCase())) return formError(f, 'This material already exists.');
      const m = { id: 'mx' + Date.now().toString(36), name, short: name, ml: name, group: f.mgroup.value, unit: f.munit.value, supplier: f.msup.value, rate, lots: [], custom: true };
      (overlay.mats ||= []).push(m); touched.push(m.id); commit(`New material – ${name} (${m.unit})`); closeSheet();
      const mf = document.querySelector('form[data-form="material"]');
      if (mf) {
        mf.mgrp.value = m.group; FORM_UPDATE.material(mf, mf.mgrp); mf.mat.value = m.id; mf.mat.dispatchEvent(new Event('change', { bubbles: true }));
        mf.mat.classList.add('flash'); setTimeout(() => mf.mat.classList.remove('flash'), 1600);
      }
      toast(`“${name}” added and selected`);
    },
    cat(f) {
      const err = required(f, ['catname']); if (err) return formError(f, err);
      const name = f.catname.value.trim().replace(/\s+/g, ' ');
      if (SEED.categories.some((ct) => ct.en.toLowerCase() === name.toLowerCase() || ct.ml === name)) return formError(f, 'This category already exists.');
      const ct = { id: 'cx' + Date.now().toString(36), en: name, ml: name, share: 0, color: CAT_COLORS[(overlay.cats || []).length % CAT_COLORS.length], custom: true };
      (overlay.cats ||= []).push(ct); touched.push(ct.id); commit(`New budget category – ${name}`); closeSheet();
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
        inp2.closest('.field').classList.add('flash'); inp2.focus(); FORM_UPDATE.site(sf);
      } else render({ keepScroll: true });
      toast(`“${name}” added to budget categories`);
    },
  };
  // ---------- project documents ----------
  function docRecord(pid, d) {
    return { id: newId('DOC'), pid, name: (d.name || 'Document').trim() || 'Document', kind: d.kind, mime: d.res.mime, blob: d.res.blob, size: d.res.size, origSize: d.res.origSize, w: d.res.w, h: d.res.h, thumb: d.res.thumb, date: TODAY, added: new Date().toISOString() };
  }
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
    const pid = input.dataset.pid; const p = proj(pid); const existing = DOCS.list(pid).slice(); const saved = [];
    toast(files.length > 1 ? `Compressing ${files.length} files…` : 'Compressing…');
    let before = 0; let after = 0;
    for (const file of files) {
      const kind = existing.some((d) => d.kind === 'contract') ? 'other' : 'contract';
      try {
        const res = await DOCS.compress(file);
        const rec = docRecord(pid, { name: defaultDocName(kind, file, existing), kind, res });
        await DOCS.put(rec); existing.push(rec); saved.push(rec); before += res.origSize; after += res.size; touched.push(rec.id);
      } catch (e) { toast(e.message === 'unreadable' ? `${file.name}: could not be read` : e.message); }
    }
    if (!saved.length) return;
    commit(`Documents – ${p.name} (${saved.length})`);
    toast(`${saved.length} ${saved.length === 1 ? 'document' : 'documents'} saved · ${DOCS.kb(after)}${before > after ? ` (was ${DOCS.kb(before)})` : ''}`);
    render({ keepScroll: true });
  }
  function siteDocs(p) {
    const docs = DOCS.list(p.id);
    const head = `<div class="card docs-head">${sectionHead(t('Documents'), docs.length ? `<span class="muted small">${docs.length} · ${DOCS.kb(sum(docs, (d) => d.size))}</span>` : '')}
      ${docPickers('site', p.id)}
      ${docs.some((d) => d.mime === 'image/jpeg') ? `<div class="two"><button class="btn ghost" data-act="docs-pdf" data-pid="${p.id}">${icon('download', 18)} ${t('All as PDF')}</button><button class="btn ghost" data-act="docs-print" data-pid="${p.id}">${icon('printer', 18)} ${t('Print all')}</button></div>` : ''}</div>`;
    if (!docs.length) return head + `<div class="card">${empty(t('No documents yet. Add photos of the signed contract, approved plans or permits.'), 'file')}</div>`;
    const order = DOC_KINDS.map(([k]) => k);
    return head + `<div class="card list">${docs.slice().sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).map((d) => { const pdf = d.mime === 'application/pdf';
      return `<button class="li act doc-row" data-act="doc-open" data-id="${d.id}"><span class="li-ic ${pdf ? 'tone-red' : 'tone-blue'}">${icon(pdf ? 'file' : 'image', 15)}</span>
        <span class="li-main"><b>${esc(d.name)}</b><span>${docKind(d.kind)} · ${pdf ? 'PDF' : 'JPG'} · ${DOCS.kb(d.size)}</span></span><span class="li-amt"><small>${isPending(d.id) ? `<span class="act-pend" title="${t('Waiting to upload')}">${icon('cloudOff', 11)}</span> ` : ''}${dShort(d.date)}</small></span></button>`; }).join('')}</div>`;
  }
  // ---------- site photo gallery ----------
  const PHOTO_SIZE = { edge: 1600, min: 1280, target: 300 * 1024 };
  // sample photos for the four sample sites: [image, caption, date], newest first. Photos added by the user come before them.
  const SAMPLE_WH = { site: [800, 450], mat: [240, 240], g: [800, 600], 'g-excavation': [800, 533], 'g-mixer': [800, 533], 'g-nearly': [800, 450], 'g-plaster2': [600, 800] };
  const SAMPLE_PHOTOS = {
    P1: [['site-p1', 'Front wall and arch', '2026-12-08'], ['g-plaster2', 'Plastering the outer wall', '2026-12-02'], ['mat-wood', 'Door and window timber', '2026-11-24'], ['mat-bricks', 'Bricks for the walls', '2026-10-12'], ['mat-cement', 'Cement stock', '2026-09-03'], ['g-mixing', 'Mixing concrete for the slab', '2026-08-12'], ['mat-steel', 'Steel bars for columns', '2026-07-18'], ['mat-m40', '40 mm metal unloaded', '2026-06-09']],
    P2: [['site-p2', 'Ground floor brickwork', '2026-12-05'], ['g-walls', 'Brick walls going up', '2026-11-10'], ['mat-blocks', 'Solid blocks delivered', '2026-10-20'], ['g-mixer', 'Concrete mixer on site', '2026-09-08'], ['mat-steel', 'Steel bars for the slab', '2026-08-11'], ['mat-m20', '20 mm metal checked', '2026-06-25'], ['g-rebar', 'Column footings and steel', '2026-05-12'], ['mat-cement', 'Cement stock', '2026-04-16']],
    P3: [['site-p3', 'Foundation stone work', '2026-12-04'], ['g-beams', 'Foundation beams', '2026-11-27'], ['mat-steel', 'Steel bars for the belt', '2026-11-19'], ['g-basement', 'Basement work', '2026-10-20'], ['mat-m40', '40 mm metal unloaded', '2026-10-06'], ['g-trenches', 'Footing trenches', '2026-09-28'], ['g-excavation', 'Excavation', '2026-09-17'], ['mat-cement', 'Cement stock', '2026-09-15']],
    P4: [['g-finished', 'Finished house', '2026-03-28'], ['site-p4', 'Finished front view', '2026-03-26'], ['g-entrance', 'Entrance and gate', '2026-03-20'], ['mat-tiles', 'Floor tiles delivered', '2026-02-10'], ['g-nearly', 'Painting done, yard work left', '2026-01-22'], ['mat-wood', 'Timber for doors', '2025-12-15'], ['mat-bricks', 'Bricks for the walls', '2025-10-08'], ['mat-m20', '20 mm metal checked', '2025-07-21'], ['mat-steel', 'Steel bars for columns', '2025-06-30']],
  };
  const sitePhotos = (p) => DOCS.photos(p.id).slice().reverse().map((d) => ({ id: d.id, blob: d.blob, thumb: d.thumb, w: d.w, h: d.h, name: d.name, meta: `${dFmt(d.date)} · ${DOCS.kb(d.size)}` }))
    .concat((SAMPLE_PHOTOS[p.id] || []).map(([f, name, date]) => ({ f, name, date, wh: SAMPLE_WH[f] || SAMPLE_WH[f.split('-')[0]] })).map(({ f, name, date, wh }) => ({ src: `img/${f}.jpg`, thumb: `img/${f}.jpg`, w: wh[0], h: wh[1], name, meta: `${dFmt(date)} · Sample photo` })));
  function siteGallery(p) {
    const ph = sitePhotos(p);
    return `<div class="card gal-card">${sectionHead(`${t('Photo Gallery')} <span class="muted small">${ph.length}</span>`, `<span class="gal-add"><label class="mini-btn">${icon('camera', 14)} ${t('Camera')}<input type="file" accept="image/*" capture="environment" data-photopick="${p.id}"></label><label class="mini-btn">${icon('image', 14)} ${t('Upload')}<input type="file" accept="image/*" multiple data-photopick="${p.id}"></label></span>`)}
      ${ph.length ? `<div class="gal">${ph.map((x, i) => { const ar = Math.max(0.5, Math.min(2.4, (x.w || 4) / (x.h || 3))); return `<button style="flex:${ar.toFixed(3)} 1 ${Math.round(ar * 100)}px" data-act="photo-open" data-pid="${p.id}" data-i="${i}" aria-label="${t('Open photo')} ${i + 1}"><img src="${x.thumb}" alt="${esc(x.name)}" loading="lazy"></button>`; }).join('')}<i></i></div>` : `<p class="muted small gal-none">${t('No photos yet. Take a photo or upload from your phone.')}</p>`}${SAMPLE_PHOTOS[p.id] ? '<a class="gal-cr" href="#/credits">Sample photo credits</a>' : ''}</div>`;
  }
  async function handlePhotoPick(input) {
    const files = [...(input.files || [])]; input.value = ''; if (!files.length) return;
    const p = proj(input.dataset.photopick); let before = 0; let after = 0; let n = 0; const bad = [];
    toast(files.length > 1 ? `Compressing ${files.length} photos…` : t('Compressing…'));
    for (const file of files) {
      try {
        if (/pdf/i.test(file.type)) throw new Error('unreadable');
        const res = await DOCS.compress(file, PHOTO_SIZE); const rec = docRecord(p.id, { name: 'Site photo', kind: 'photo', res });
        await DOCS.put(rec); touched.push(rec.id); n++; before += res.origSize; after += res.size;
      } catch (e) { bad.push(e.message === 'unreadable' ? `${file.name}: could not be read` : e.message); }
    }
    if (n) { commit(`Photos – ${p.name} (${n})`); render({ keepScroll: true }); }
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
    const it = pv.items[pv.i]; const n = pv.items.length; if (viewerUrl) { URL.revokeObjectURL(viewerUrl); viewerUrl = null; }
    pv.img.src = it.blob ? (viewerUrl = URL.createObjectURL(it.blob)) : it.src; pv.img.alt = it.name; pv.s = 1; pv.x = pv.y = 0; placePhoto();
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
  async function docsPdf(docs, title) {
    try { const blob = await DOCS.toPdf(docs, title); saveBlob(blob, fileSlug(title) + '.pdf'); toast(`PDF ready · ${DOCS.kb(blob.size)}`); } catch (e) { toast(e.message); }
  }
  async function docsPrint(docs) {
    const imgs = docs.filter((d) => d.mime === 'image/jpeg'); if (!imgs.length) return toast('No photos to print');
    if (EMBEDDED) return toast('This preview cannot open the print dialog.');
    const urls = imgs.map((d) => URL.createObjectURL(d.blob));
    const root = document.getElementById('print-root');
    root.innerHTML = urls.map((u, i) => `<div class="pr-doc"><img src="${u}" alt="${esc(imgs[i].name)}"></div>`).join('');
    await Promise.all([...root.querySelectorAll('img')].map((im) => (im.decode ? im.decode().catch(() => {}) : null)));
    window.print(); setTimeout(() => urls.forEach((u) => URL.revokeObjectURL(u)), 60000);
  }
  let viewerUrl = null;
  function closeViewer() { pv = null; const v = document.getElementById('viewer'); if (v) v.remove(); if (viewerUrl) { URL.revokeObjectURL(viewerUrl); viewerUrl = null; } }
  function openViewer(id) {
    const d = DOCS.get(id); if (!d) return; closeViewer(); closeSheet();
    viewerUrl = URL.createObjectURL(d.blob); const isImg = d.mime === 'image/jpeg';
    const el = document.createElement('div'); el.id = 'viewer'; el.className = 'viewer'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', d.name);
    el.innerHTML = `<div class="vw-bar"><button class="icon-btn glass" data-act="viewer-close" aria-label="Close">${icon('back')}</button><div class="vw-t"><b>${esc(d.name)}</b><small>${docKind(d.kind)} · ${dFmt(d.date)} · ${DOCS.kb(d.size)}${d.w ? ` · ${d.w}×${d.h}` : ''}</small></div></div>
      <div class="vw-body">${isImg ? `<img src="${viewerUrl}" alt="${esc(d.name)}" data-act="viewer-zoom" title="Tap to zoom">` : `<div class="vw-pdf">${icon('file', 56)}<p>${esc(d.name)}.pdf</p><a class="btn primary" href="${viewerUrl}" target="_blank" rel="noopener">${t('Open PDF')}</a></div>`}</div>
      <div class="vw-actions">
        <button data-act="doc-dl" data-id="${d.id}">${icon('download', 20)}<span>${isImg ? 'JPG' : 'PDF'}</span></button>
        ${isImg ? `<button data-act="doc-pdf" data-id="${d.id}">${icon('file', 20)}<span>PDF</span></button>` : ''}
        <button data-act="doc-share" data-id="${d.id}">${icon('share', 20)}<span>${t('Share')}</span></button>
        ${isImg ? `<button data-act="doc-print" data-id="${d.id}">${icon('printer', 20)}<span>${t('Print')}</span></button>` : ''}
        <button data-act="doc-del" data-id="${d.id}" class="danger">${icon('trash', 20)}<span>${t('Delete')}</span></button></div>`;
    app.appendChild(el);
  }
  // worker photo: centre-cropped square, 192 px JPEG (about 10 KB), so it can live with the worker record
  function handleWorkerPhoto(input) {
    const file = input.files && input.files[0]; if (!file) return;
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => {
      const side = Math.min(img.width, img.height); const N = 192; const c = document.createElement('canvas'); c.width = N; c.height = N;
      c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, N, N);
      const data = c.toDataURL('image/jpeg', 0.72); URL.revokeObjectURL(url);
      const wid = input.dataset.wphoto;
      if (wid) { editRec('workers', wid, { photo: data }); commit(`Photo updated – ${worker(wid).name}`); render({ keepScroll: true }); toast('Photo saved'); return; }
      const f = input.closest('form'); f.photo.value = data; const pv = f.querySelector('.wp-prev'); pv.src = data; pv.hidden = false;
      f.querySelector('.wp-attach span').textContent = 'Photo added · tap to change';
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast('Could not read that image'); };
    img.src = url;
  }
  function handleAttach(input) {
    const file = input.files && input.files[0]; if (!file) return;
    const f = input.closest('form'); const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 1280; const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); const data = c.toDataURL('image/jpeg', 0.7);
      f.attachment.value = data; const pv = f.querySelector('.att-prev'); pv.src = data; pv.hidden = false; URL.revokeObjectURL(url);
      if (f.dataset.form === 'wages') wagesSummary(input);
      const nm = f.querySelector('.att-prev'); nm.scrollIntoView({ block: 'nearest' });
      toast(`Photo attached (${Math.round((data.length * 0.75) / 1024)} KB after compression)`);
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast('Could not read that image', false); };
    img.src = url; input.value = '';
  }

  // ================= render =================
  let lastRoute = '';
  function render({ keepScroll = false, force = false } = {}) {
    const r = route();
    const locked = !sessionStorage.getItem('cf-unlocked');
    if (locked && !['splash', 'login'].includes(r.name)) { replaceTo('#/splash'); return; }
    const key = location.hash;
    if (keepScroll && !force && key === lastRoute && ['new', 'edit', 'wages', 'attendance'].includes(r.name) && app.querySelector('form[data-form]')) { refreshSyncChip(); return; }
    const sc = app.querySelector('.scroll'); const prevTop = sc ? sc.scrollTop : 0;
    let v;
    switch (r.name) {
      case 'splash': v = vSplash(); break;
      case 'login': v = vLogin(); break;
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
      case 'notifications': v = vNotifications(); break;
      case 'activity': v = vActivity(); break;
      case 'credits': v = vCredits(); break;
      case 'edit': v = fSite(r.q, r.parts[2]); break;
      case 'new': v = ({ material: fMaterial, expense: fExpense, receipt: fReceipt, 'supplier-payment': fSupplierPay, 'worker-payment': fWorkerPay, site: fSite, worker: fWorker, supplier: fSupplier, person: fPerson }[r.parts[1]] || vNotFound)(r.q); break;
      default: v = vNotFound();
    }
    const over = keepScroll && key === lastRoute ? ['viewer', 'sheet', 'np'].map((id) => document.getElementById(id)).filter(Boolean) : [];
    app.innerHTML = `<div class="screen ${r.name}${key !== lastRoute ? ' enter' : ''}">${statusBar()}<div class="scroll">${v.html}</div>${v.nav ? bottomNav(v.nav) : ''}</div>`;
    over.forEach((x) => app.appendChild(x));
    const sc2 = app.querySelector('.scroll');
    if (keepScroll && key === lastRoute) sc2.scrollTop = prevTop;
    const tabOn = app.querySelector('.tabs .on'); if (tabOn) tabOn.parentElement.scrollLeft = tabOn.offsetLeft - (tabOn.parentElement.clientWidth - tabOn.offsetWidth) / 2; // keep the open tab in view
    const opened = key !== lastRoute; lastRoute = key; const form = app.querySelector('form[data-form]'); let back = false;
    if (form && (r.name === 'new' || r.name === 'edit')) { back = restoreDraft(form, key); if (!back && FORM_UPDATE[form.dataset.form]) FORM_UPDATE[form.dataset.form](form); }
    if (r.name === 'attendance' || r.name === 'wages') wagesSummary();
    if (form && opened && !back) focusFirst(form);
    document.querySelectorAll('.side [data-go]').forEach((a) => a.classList.toggle('on', a.dataset.go === '#/' + r.parts.join('/')));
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
  overlay = loadOverlay();
  window.I18N.setLang(overlay.prefs.lang || 'en');
  buildDb();
  if (!location.hash) { replacing = true; location.replace('#/splash'); }
  render();
  scheduleSync();
  DOCS.init().then((l) => { if (l.length && /^#\/site\//.test(location.hash)) render({ keepScroll: true }); });
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    // keep phones on the latest version: check for an update on open and whenever the app comes back to the screen,
    // then switch over (straight away on ordinary screens; with a tap when a form or sheet is open, so nothing typed is lost)
    const hadController = !!navigator.serviceWorker.controller; let reloading = false;
    const busy = () => /^#\/(new\/|edit\/|wages|attendance)/.test(location.hash) || !!document.getElementById('sheet');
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
