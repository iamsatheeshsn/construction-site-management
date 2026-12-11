/* ConstructFlow — clickable PWA prototype.
 * No backend: the sample data comes from data.js; anything you add is kept in this browser (localStorage)
 * and queued as "pending sync" to demonstrate the offline-first behaviour of the real app. */
(function () {
  'use strict';
  const { icon, house, material: matImg, logo, avatar, sitePhoto, splashPhoto, face, skyline, statusBar } = window.GFX;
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
    for (const p of db.payments) { if (p.cat === 'equipment') p.cat = 'transport'; if (p.kind === 'expense') { delete p.funding; p.common = true; } } // expenses use the common project fund
    for (const b of Object.values(db.projectBudgets)) if ('equipment' in b) { b.transport = (b.transport || 0) + b.equipment; delete b.equipment; }
    for (const tb of ['materialReceipts', 'attendance', 'payments', 'adjustments', 'receipts']) db[tb].sort(byDate);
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
  const byP = (tb, pid) => M(`${tb}:${pid}`, () => (pid ? db[tb].filter((r) => r.pid === pid) : db[tb]));
  const inRange = (d, r) => !r || ((!r.from || d >= r.from) && (!r.to || d <= r.to));
  const rk = (r) => (r ? `${r.from || ''}~${r.to || ''}` : '');

  // ================= calculations =================
  function costs(pid, range) {
    return M(`costs:${pid}:${rk(range)}`, () => {
      const c = Object.fromEntries(SEED.categories.map((ct) => [ct.id, 0]));
      for (const m of byP('materialReceipts', pid)) if (inRange(m.date, range)) c.materials += m.amount;
      for (const a of byP('attendance', pid)) if (inRange(a.date, range)) c.labour += a.wage;
      for (const p of byP('payments', pid)) if (p.kind === 'expense' && inRange(p.date, range)) c[p.cat] = (c[p.cat] || 0) + p.amount;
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
  function workerLedger(wid, pid) {
    return M(`wl:${wid}:${pid}`, () => {
      const att = byP('attendance', pid).filter((a) => a.wid === wid);
      const pays = byP('payments', pid).filter((p) => p.wid === wid);
      const adj = byP('adjustments', pid).filter((a) => a.wid === wid);
      const days = sum(att, (a) => (a.status === 'present' ? 1 : a.status === 'half' ? 0.5 : 0));
      const earned = sum(att, (a) => a.wage);
      const salary = sum(pays.filter((p) => p.kind === 'salary'), (p) => p.amount);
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
      const act = activeProjects();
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

  function notifications() {
    return M('notes', () => {
      const out = [];
      for (const p of activeProjects()) {
        const s = projectStats(p.id);
        if (s.over) out.push({ icon: 'alert', tone: 'red', title: `${p.name} is over budget`, body: `Cost to date ${inrK(s.cost)} against a budget of ${inrK(p.budget)} (over by ${inr(-s.remaining)}).`, go: `#/site/${p.id}/budget` });
        else if (s.used >= 90) out.push({ icon: 'alert', tone: 'orange', title: `${p.name} has used ${s.used}% of its budget`, body: `Cost to date ${inrK(s.cost)} against a budget of ${inrK(p.budget)}. ${inr(s.remaining)} left.`, go: `#/site/${p.id}/budget` });
        const marked = byP('attendance', p.id).some((a) => a.date === TODAY);
        if (!marked && crewOn(p.id, TODAY).length) out.push({ icon: 'clock', tone: 'orange', title: `Wages not entered – ${p.name}`, body: `${crewOn(p.id, TODAY).length} workers are assigned to this site today.`, go: `#/wages?site=${p.id}` });
        if (s.available < 150000) out.push({ icon: 'wallet', tone: 'orange', title: `Low funds – ${p.name}`, body: `Only ${inr(s.available)} available for this site.`, go: `#/site/${p.id}/funds` });
      }
      const dues = db.suppliers.map((sp) => ({ sp, due: sum(db.projects, (p) => supplierStats(sp.id, p.id).due) })).filter((x) => x.due > 50000).sort((a, b) => b.due - a.due);
      for (const { sp, due } of dues.slice(0, 2)) out.push({ icon: 'truck', tone: 'blue', title: `${inr(due)} due to ${sp.name}`, body: 'Outstanding for material deliveries.', go: `#/supplier/${sp.id}` });
      const wd = sum(activeProjects(), (p) => projectStats(p.id).wageDue);
      if (wd > 0) out.push({ icon: 'users', tone: 'blue', title: `Wages due this week: ${inr(wd)}`, body: 'Weekly wages are settled on Saturday.', go: '#/workers' });
      for (const p of db.projects.filter((x) => x.status === 'completed')) out.push({ icon: 'trophy', tone: 'green', title: `Final P&L ready – ${p.name}`, body: `Profit ${inr(pnl(p.id).profit)} on revenue ${inrK(pnl(p.id).revenue)}.`, go: `#/site/${p.id}/pnl` });
      return out;
    });
  }

  function activity(pid, limit = 6) {
    const items = [];
    for (const m of byP('materialReceipts', pid)) {
      const it = m.items[0]; const mt = mat(it.mat);
      items.push({ date: m.date, ts: m._ts, id: m.id, icon: 'cart', tone: 'green', title: 'Material Purchase', sub: `${mt.short} - ${qtyFmt(it.qty, it.unit)}`, amount: -m.amount, pid: m.pid, act: 'mr-detail' });
    }
    for (const r of byP('receipts', pid)) items.push({ date: r.date, ts: r._ts, id: r.id, icon: 'rupee', tone: 'blue', title: r.type === 'revenue' ? 'Client Payment' : 'Funds Received', sub: `${person(r.person).name}`, amount: r.amount, pid: r.pid, go: `#/person/${r.person}` });
    const wages = {};
    for (const p of byP('payments', pid)) {
      if (p.kind === 'salary') { const k = p.pid + p.date; (wages[k] ||= { date: p.date, ts: p._ts, pid: p.pid, n: 0, amount: 0, id: p.id }); wages[k].n++; wages[k].amount += p.amount; continue; }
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
    sitesTab: 'active', matGroup: 'All', matSite: '', matQuery: '', matSearch: false, matLimit: 30,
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
  const back = () => { if (depth > 0) { goingBack = true; history.back(); } else replaceTo('#/home'); };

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

  function actItem(a) {
    const attrs = a.act ? `data-act="${a.act}" data-id="${a.id}"` : `data-go="${a.go}"`;
    return `<button class="li" ${attrs}><span class="li-ic tone-${a.tone}">${icon(a.icon, 20)}</span>
      <span class="li-main"><b>${esc(a.title)}</b><span>${esc(a.sub)}</span><span class="li-meta">${proj(a.pid) ? esc(proj(a.pid).name) + ' · ' : ''}${dShort(a.date)}${pendingTag(a.id)}</span></span>
      <span class="li-amt ${a.amount > 0 ? 'pos' : ''}">${a.amount > 0 ? '+' : ''}${inr(Math.abs(a.amount))}</span></button>`;
  }

  // ---------- charts ----------
  function areaChart(points, { budget = 0, h = 160, color = '#3FAE1A' } = {}) {
    const W = 330, H = h, pl = 10, pr = 14, pt = 30, pb = 24; const n = points.length;
    const max = Math.max(budget, ...points.map((p) => p.v), 1) * 1.04;
    const x = (i) => pl + (n === 1 ? (W - pl - pr) / 2 : (i * (W - pl - pr)) / (n - 1));
    const y = (v) => pt + (H - pt - pb) * (1 - v / max);
    const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.v).toFixed(1)}`).join(' ');
    const area = `${line} L${x(n - 1).toFixed(1)} ${H - pb} L${x(0).toFixed(1)} ${H - pb}Z`;
    const grid = [0.25, 0.5, 0.75, 1].map((g) => `<line x1="${pl}" x2="${W - pr}" y1="${y(max * g / 1.04)}" y2="${y(max * g / 1.04)}" stroke="#E6EBF5"/>`).join('');
    const by = y(budget);
    const last = points[n - 1];
    return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Cumulative spend by month">
      <defs><linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".35"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
      ${grid}${budget ? `<line x1="${pl}" x2="${W - pr}" y1="${by}" y2="${by}" stroke="#E5484D" stroke-dasharray="4 4"/><text x="${pl + 2}" y="${by - 5}" font-size="10" fill="#C2353A">Budget ${inrK(budget)}</text>` : ''}
      <path d="${area}" fill="url(#ag)"/><path d="${line}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/>
      ${points.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.v)}" r="${i === n - 1 ? 5 : 3.5}" fill="${i === n - 1 ? '#F6B94A' : color}" stroke="#fff" stroke-width="1.5"/>`).join('')}
      ${points.map((p, i) => `<text x="${x(i)}" y="${H - 6}" font-size="10" text-anchor="middle" fill="#5B6787">${p.label}</text>`).join('')}
      <g transform="translate(${Math.min(x(n - 1) - 34, W - 74)} ${Math.max(2, y(last.v) - 26)})"><rect width="64" height="18" rx="9" fill="#fff" stroke="#D5DCEA"/><text x="32" y="12.5" font-size="10" font-weight="700" text-anchor="middle" fill="#0F1B3D">${inrK(last.v)}</text></g>
    </svg>`;
  }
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
      <div class="splash-top">${logo(112)}<div class="brand">Construct<span>Flow</span></div><div class="tag">${t('Build')} • ${t('Track')} • ${t('Grow')}</div></div>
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

  // the same five actions, in the same order, on Home and inside every project
  const quickRow = (pid) => { const q = pid ? `?site=${pid}` : ''; return `<div class="qa qa5 qa6" role="toolbar" aria-label="${t('Quick Actions')}">
      <button data-go="#/new/site"><span class="qa-ic navy">${icon('sites', 22)}</span>${t('Add Site')}</button>
      <button data-go="#/new/receipt${q}"><span class="qa-ic green">${icon('rupee', 22)}</span>${t('Receive Funds')}</button>
      <button data-go="#/new/expense${q}"><span class="qa-ic blue">${icon('receipt', 22)}</span>${t('Add Expense')}</button>
      <button data-go="#/new/material${q}"><span class="qa-ic orange">${icon('cart', 22)}</span>${t('Add Material')}</button>
      <button data-act="${pid ? 'add-workers' : 'workers-pick'}"${pid ? ` data-site="${pid}"` : ''}><span class="qa-ic teal">${icon('hardhat', 20)}</span>${t('Add Workers')}</button>
      <button data-act="wages-pick"${pid ? ` data-site="${pid}"` : ''}><span class="qa-ic purple">${icon('users', 22)}</span>${t('Wages')}</button></div>`; };
  const siteQuickRow = (pid) => `<div class="qa qa-site" role="toolbar" aria-label="${t('Quick Actions')}">
      <button data-go="#/new/expense?site=${pid}"><span class="qa-ic blue">${icon('receipt', 22)}</span>${t('Add Expense')}</button>
      <button data-go="#/new/receipt?site=${pid}"><span class="qa-ic green">${icon('rupee', 22)}</span>${t('Add Income')}</button>
      <button data-go="#/new/material?site=${pid}"><span class="qa-ic orange">${icon('cart', 22)}</span>${t('Add Material')}</button>
      <button data-act="add-workers" data-site="${pid}"><span class="qa-ic teal">${icon('hardhat', 22)}</span>${t('Add Workers')}</button>
      <button data-go="#/wages?site=${pid}"><span class="qa-ic purple">${icon('users', 22)}</span>${t('Wages')}</button></div>`;
  const wface = (w, size = 44) => (w.photo ? `<img class="w-photo" src="${w.photo}" width="${size}" height="${size}" alt="" style="width:${size}px;height:${size}px">` : face(w.name, size));
  const HOME_TILES = 9; // three rows of three; with more sites the last tile becomes "+N more"
  function vHome() {
    const notes = notifications().length;
    const list = activeProjects().concat(db.projects.filter((p) => p.status === 'completed'));
    const tile = (p) => {
      const done = p.status === 'completed';
      return `<button class="pgrid-card" data-go="#/site/${p.id}" aria-label="${esc(p.name)}, ${t(done ? 'Completed' : 'Active')}">${sitePhoto(p, { building: !done })}
        <span class="pill ${done ? 'done' : 'act'}">${t(done ? 'Completed' : 'Active')}</span>
        <span class="pgrid-ov"><b>${esc(p.name)}</b><span>${icon('pin', 12)} ${esc(p.location.split(',')[0])}</span></span></button>`;
    };
    return {
      nav: 'home', html: `<div class="hdr hdr-home hdr-slim">
        <div class="tb">${SHOW_MENU ? `<button class="icon-btn w" data-go="#/more" aria-label="Menu">${icon('menu')}</button>` : ''}<div class="tb-title"></div>
        <div class="tb-actions"><span data-syncslot>${syncChip()}</span><button class="icon-btn w bell" data-go="#/notifications" aria-label="Notifications, ${notes} new">${icon('bell')}${notes ? `<span class="badge">${notes}</span>` : ''}</button></div></div>
        <h1 class="hello">${t('Hello')}, Shijesh <span class="wave" aria-hidden="true">👋</span></h1><p class="sub-w">${t('Manage your construction business')}</p></div>
      <div class="body">
        ${sectionHead(t('Projects'), `<button class="link" data-go="#/sites">${t('View All')} ${icon('chevron', 14)}</button>`)}
        <div class="pgrid" aria-label="Projects">${list.slice(0, list.length > HOME_TILES ? HOME_TILES - 1 : HOME_TILES).map(tile).join('')}${list.length > HOME_TILES ? `<button class="pgrid-card pgrid-more" data-go="#/sites"><b>+${list.length - HOME_TILES + 1}</b><span>more projects</span></button>` : ''}</div>
        ${sectionHead(t('Quick Actions'), `<button class="link" data-act="fab">${t('View All')} ${icon('chevron', 14)}</button>`)}
        ${quickRow()}
        ${sectionHead(t('Recent Activity'), `<button class="link" data-go="#/activity">${t('View All')}</button>`)}
        <div class="card list">${activity(null, 5).map(actItem).join('')}</div>
      </div>`,
    };
  }

  function siteCard(p) {
    const s = projectStats(p.id); const done = p.status === 'completed';
    return `<button class="site-card" data-go="#/site/${p.id}"><span class="sc-img">${sitePhoto(p, { building: !done })}<span class="pill ${done ? 'done' : 'act'}">${t(done ? 'Completed' : 'Active')}</span></span>
      <span class="sc-body"><b>${esc(p.name)}</b><span class="muted">${icon('pin', 14)} ${esc(p.location)}${p.area ? ` · ${num(p.area)} sq ft` : ''}</span>
      <span class="row between sc-prog"><span>${t('Budget used')}</span><b class="${s.over ? 'neg' : ''}">${s.used}%</b></span>${bar(Math.min(100, s.used), s.over ? '#E5484D' : undefined)}
      <span class="sc-nums"><span><small>${t('Budget')}</small><b>${inrK(p.budget)}</b></span><span><small>${t('Spent')}</small><b>${inrK(s.cost)}</b></span><span><small>${done ? t('Profit') : t('Available')}</small><b class="${done ? (pnl(p.id).profit >= 0 ? 'pos' : 'neg') : ''}">${inrK(done ? pnl(p.id).profit : s.available)}</b></span></span>
      ${!done && s.over ? `<span class="warn">${icon('alert', 14)} Over budget by ${inr(-s.remaining)}</span>` : ''}${pendingTag(p.id)}</span></button>`;
  }
  function vSites() {
    const list = db.projects.filter((p) => ui.sitesTab === 'all' || (ui.sitesTab === 'active' ? p.status !== 'completed' : p.status === 'completed'));
    return {
      nav: 'sites', html: `${topbar(t('Sites'), { backBtn: false, actions: `<button class="icon-btn w" data-go="#/new/site" aria-label="${t('Add Site')}">${icon('plus')}</button>` })}
      <div class="body">${chips('sites-tab', [['active', t('Active')], ['completed', t('Completed')], ['all', t('All')]], ui.sitesTab)}
      ${list.length ? list.map(siteCard).join('') : empty('No sites here yet.', 'sites')}</div>`,
    };
  }

  // ---------- project detail ----------
  const SITE_TABS = [['overview', 'Overview'], ['docs', 'Documents'], ['materials', 'Materials'], ['expenses', 'Expenses'], ['funds', 'Funds'], ['labour', 'Members'], ['budget', 'Budget'], ['pnl', 'Profit & Loss']];
  function vSite(id, tab = 'overview') {
    const p = proj(id); if (!p) return vNotFound();
    const s = projectStats(id); const done = p.status === 'completed';
    const body = { overview: siteOverview, docs: siteDocs, materials: siteMaterials, expenses: siteExpenses, funds: siteFunds, labour: siteLabour, budget: siteBudget, pnl: sitePnl }[tab] || siteOverview;
    return {
      nav: 'sites', html: `<div class="hero">${sitePhoto(p, { building: !done })}<div class="hero-bar"><button class="icon-btn glass" data-act="back" aria-label="Back">${icon('back')}</button><h1>${t('Project Details')}</h1><button class="icon-btn glass" data-act="site-menu" data-id="${id}" aria-label="Site options">${icon('more', 20)}</button></div>
        <span class="pill ${done ? 'done' : 'act'} hero-pill">${t(done ? 'Completed' : 'Active')}</span></div>
      <div class="body pull">
        <div class="card pd-head"><h2>${esc(p.name)}</h2><p class="muted">${icon('pin', 14)} ${esc(p.location)}${p.area ? ` · ${num(p.area)} sq ft` : ''}</p>
          <div class="pd-dates"><span>${icon('calendar', 18)}<span><small>${t('Start')}</small><b>${dFmt(p.start)}</b></span></span><span>${icon('calendar', 18)}<span><small>${t(done ? 'Completed on' : 'Expected')}</small><b>${dFmt(done ? p.actualEnd : p.expectedEnd)}</b></span></span></div>
          <div class="pd-tiles"><span class="tile">${icon('target', 18)}<span><small>${t('Budget')}</small><b>${inr(p.budget)}</b></span></span><span class="tile">${icon('pie', 18)}<span><small>${t('Spent')}</small><b>${inr(s.cost)}</b></span></span></div>
        </div>
        <div class="card qa-card">${siteQuickRow(id)}</div>
        <div class="tabs" role="tablist">${SITE_TABS.map(([k, l]) => `<button role="tab" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}" data-act="site-tab" data-v="#/site/${id}/${k}">${t(l)}${k === 'docs' && DOCS.list(id).length ? ` <span class="tab-n">${DOCS.list(id).length}</span>` : ''}</button>`).join('')}</div>
        ${body(p, s)}
      </div>`,
    };
  }
  function monthlyCumulative(pid) {
    const p = proj(pid); const end = p.status === 'completed' ? p.actualEnd : TODAY;
    const months = monthsBetween(p.start, end);
    let acc = 0;
    return months.map((m) => { const r = { from: m + '-01', to: m + '-31' }; acc += costs(pid, r).total; return { label: MONTHS[+m.slice(5) - 1], v: acc, key: m }; });
  }
  function siteOverview(p, s) {
    const pts = monthlyCumulative(p.id).slice(-8);
    const cl = person(p.client);
    return `${p.desc ? `<div class="card">${sectionHead(t('About this project'))}<p class="pre">${esc(p.desc)}</p></div>` : ''}<div class="card">${sectionHead('Spend to date')}${pts.length && pts[pts.length - 1].v ? areaChart(pts, { budget: p.budget }) : empty('No costs recorded yet.', 'trend')}</div>
      <div class="card">${kv([
        ['Client', `<a href="#/person/${p.client}">${esc(cl.name)}</a>`],
        cl.phone && [t('Client phone'), `<a href="tel:${esc(cl.phone.replace(/[^\d+]/g, ''))}">${esc(cl.phone)}</a>`],
        (cl.address || cl.place) && [t('Client address'), `<span class="pre">${esc(cl.address || cl.place)}</span>`],
        p.area && [t('Area (sq ft)'), `${num(p.area)} sq ft`],
        ['Funds received', inr(s.received)], ['Funds available', inr(s.available), 'hl'],
        ['Supplier dues', inr(s.supDue)], ['Wages due', inr(s.wageDue)],
        [t('Budget used'), `${s.used}% <span class="tag ${s.over ? 'bad' : 'good'}">${s.over ? t('Over budget') : t('Within budget')}</span>`],
      ])}</div>
      <button class="btn primary block" data-act="open-report" data-tab="site" data-site="${p.id}">${t('View Full Details')} ${icon('chevron', 18)}</button>`;
  }
  function siteMaterials(p) {
    const recs = byP('materialReceipts', p.id);
    const by = {};
    for (const r of recs) for (const it of r.items) { (by[it.mat] ||= { qty: 0, amount: 0, unit: it.unit }); by[it.mat].qty += it.qty; by[it.mat].amount += it.amount; }
    const rows = Object.entries(by).sort((a, b) => b[1].amount - a[1].amount);
    return `<div class="card">${sectionHead('Materials used')}<table class="tbl"><thead><tr><th>Material</th><th class="r">Qty</th><th class="r">Amount</th></tr></thead><tbody>
      ${rows.map(([m, v]) => `<tr><td>${esc(mat(m).short)}</td><td class="r">${qtyFmt(v.qty, v.unit)}</td><td class="r">${inr(v.amount)}</td></tr>`).join('')}
      </tbody><tfoot><tr><td>Total</td><td></td><td class="r">${inr(sum(rows, ([, v]) => v.amount))}</td></tr></tfoot></table></div>
      ${sectionHead('Latest receipts', `<button class="link" data-act="mat-site" data-v="${p.id}">${t('View All')}</button>`)}
      <div class="card list">${recs.slice(-8).reverse().map(mrItem).join('') || empty('No materials yet.')}</div>
      <button class="btn green block" data-go="#/new/material?site=${p.id}">${icon('plus', 20)} ${t('Add Material Receipt')}</button>`;
  }
  function payItem(pay) {
    const who = pay.kind === 'supplier' ? supplier(pay.sid).name : pay.wid ? worker(pay.wid).name : pay.paidTo || '';
    const title = pay.kind === 'supplier' ? 'Supplier payment' : pay.kind === 'salary' ? 'Wages' : pay.kind === 'advance' ? 'Advance' : catName(pay.cat);
    return `<button class="li" data-go="#/payment/${pay.id}"><span class="li-ic tone-${pay.cat === 'labour' ? 'purple' : pay.kind === 'supplier' ? 'green' : 'orange'}">${icon(pay.cat === 'labour' ? 'users' : pay.kind === 'supplier' ? 'truck' : pay.cat === 'transport' ? 'truck' : 'receipt', 20)}</span>
      <span class="li-main"><b>${esc(title)}${who ? ' – ' + esc(who) : ''}</b><span>${esc(pay.desc || '')}</span><span class="li-meta">${dFmt(pay.date)} · ${esc(pay.mode)} · ${fundNames(pay)}${pendingTag(pay.id)}</span></span><span class="li-amt">${inr(pay.amount)}</span></button>`;
  }
  const shortName = (n) => { const w = n.split(' '); return w[0] === 'Dr.' ? `${w[0]} ${w[1]}` : w[0]; };
  const fundNames = (pay) => (pay.common ? t('Project fund') : (pay.funding || []).map((f) => esc(shortName(person(f.person).name))).join(', '));
  function siteExpenses(p, s) {
    const f = ui.expFilter;
    const pays = byP('payments', p.id).filter((x) => f === 'all' || (f === 'materials' ? x.cat === 'materials' : x.cat === f)).slice().reverse();
    const c = s.costs;
    return `<div class="cat-grid">${SEED.categories.map((ct) => `<div class="cat-t"><i style="background:${ct.color}"></i><small>${catName(ct.id)}</small><b>${inrK(c[ct.id])}</b></div>`).join('')}</div>
      <p class="muted small">Costs incurred (materials received, wages earned, other expenses). The list below shows cash paid out.</p>
      ${chips('exp-filter', [['all', t('All')]].concat(SEED.categories.map((ct) => [ct.id, ct.id === 'transport' ? t('Equip. & Transport') : catName(ct.id)])), f)}
      <div class="card list">${pays.slice(0, ui.expLimit).map(payItem).join('') || empty('No payments.')}</div>
      ${pays.length > ui.expLimit ? `<button class="btn ghost block" data-act="exp-more">Show more (${pays.length - ui.expLimit})</button>` : ''}
      <button class="btn green block" data-go="#/new/expense?site=${p.id}">${icon('plus', 20)} ${t('Add Expense')}</button>`;
  }
  function personRow(pr, pid) {
    const f = personFunds(pr.id, pid);
    return `<button class="li" data-go="#/person/${pr.id}">${face(pr.name, 40)}<span class="li-main"><b>${esc(pr.name)}</b><span>${esc(pr.role)} · ${t('Received')} ${inr(f.received)}</span>${bar(pct(f.used, f.received), '', true)}</span>
      <span class="li-amt"><small>${t('Balance')}</small>${inr(f.balance)}</span></button>`;
  }
  function siteFunds(p, s) {
    const rc = byP('receipts', p.id);
    const inc = rc.filter((x) => x.type === 'revenue'); const loans = rc.filter((x) => x.type !== 'revenue');
    const tab = ui.fundsTabPid === p.id && ui.fundsTab === 'loans' ? 'loans' : 'income';
    const clients = [...new Set(inc.map((x) => x.person))].map((id) => ({ pr: person(id), total: sum(inc.filter((x) => x.person === id), (x) => x.amount) })).sort((a, b) => b.total - a.total);
    const incomeHtml = `<div class="card list">${clients.map(({ pr, total }) => `<div class="li static">${face(pr.name, 40)}<span class="li-main"><b>${esc(pr.name)}</b></span><span class="li-amt pos">${inr(total)}</span></div>`).join('') || empty('No client income yet.', 'rupee')}</div>`;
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
    return `<div class="card loan-card"><div class="lc-top">${face(pr.name, 40)}<span class="li-main"><b>${esc(pr.name)}</b><span>${esc(pr.role)}${pr.phone ? ` · ${esc(pr.phone)}` : ''}</span></span><span class="li-amt pos">${inr(r.amount)}</span></div>
      ${kv([[t('Notes'), `<span class="pre">${esc(r.note || '—')}</span>`], [t('Date'), dFmt(r.date)], [t('Payment mode'), `${esc(r.mode)}${r.ref && r.ref !== r.note ? ` · ${esc(r.ref)}` : ''}`]])}${pendingTag(r.id)}</div>`;
  }
  function siteLabour(p) {
    const done = p.status === 'completed'; const last = done ? p.actualEnd : TODAY;
    const date = ui.memPid === p.id && ui.memDate ? ui.memDate : last;
    const crew = crewOn(p.id, date); const w = wageTotals(p.id);
    const rows = crew.map((wk) => ({ wk, a: attOn(wk.id, p.id, date), l: workerLedger(wk.id, p.id) }));
    const cnt = (st) => rows.filter((r) => (st ? r.a && r.a.status === st : !r.a)).length;
    const dayPay = sum(rows, (r) => (r.a ? r.a.wage : 0));
    const label = date === TODAY ? `${t('Today')}, ${dShort(date)}` : dFmt(date);
    return `<div class="card mem-head">
        <div class="mem-date"><button class="icon-btn" data-act="mem-day" data-pid="${p.id}" data-d="${date}" data-v="-1" aria-label="Previous day" ${date <= p.start ? 'disabled' : ''}>${icon('back', 18)}</button>
          <label class="mem-dl">${icon('calendar', 16)}<b>${label}</b><input type="date" value="${date}" min="${p.start}" max="${last}" data-memdate="${p.id}" aria-label="Attendance date"></label>
          <button class="icon-btn flip" data-act="mem-day" data-pid="${p.id}" data-d="${date}" data-v="1" aria-label="Next day" ${date >= last ? 'disabled' : ''}>${icon('back', 18)}</button></div>
        <div class="mem-sum"><span class="ok"><b>${cnt('present') + cnt('half')}</b>${t('Present')}</span><span class="ab"><b>${cnt('absent')}</b>${t('Absent')}</span><span class="nm"><b>${cnt('')}</b>${t('Not marked')}</span><span class="pay"><b>${inrK(dayPay)}</b>Day's wages</span></div>
        ${!done && cnt('') ? `<button class="mini-btn" data-act="mem-all" data-pid="${p.id}" data-d="${date}">${icon('check', 14)} ${t('Mark all present')}</button>` : ''}</div>
      ${sectionHead(`${t('Members')} <span class="muted small">${crew.length}</span>`, `<span class="muted small">${t('Pay')}</span>`)}
      <div class="card mem-list">${rows.map(({ wk, a, l }) => {
        const st = a ? a.status : ''; const amt = a ? a.wage : wk.wage;
        return `<div class="mem-row">
          <button class="mem-who" data-go="#/worker/${wk.id}">${wface(wk, 44)}<span><b>${esc(wk.name)}</b><small>${esc(wk.trade)}${st === 'half' ? ' · ' + t('Half day') : ''}</small></span></button>
          <div class="pa" role="group" aria-label="Attendance for ${esc(wk.name)}">
            <button class="p${st === 'present' ? ' on' : ''}" data-act="mem-mark" data-pid="${p.id}" data-d="${date}" data-w="${wk.id}" data-v="present" aria-pressed="${st === 'present'}" ${done ? 'disabled' : ''}>${t('Present')}</button>
            <button class="a${st === 'absent' ? ' on' : ''}" data-act="mem-mark" data-pid="${p.id}" data-d="${date}" data-w="${wk.id}" data-v="absent" aria-pressed="${st === 'absent'}" ${done ? 'disabled' : ''}>${t('Absent')}</button></div>
          <div class="mem-amt ${st === 'absent' ? 'zero' : st ? 'earned' : 'rate'}"><b>${inr(amt)}</b><small>${st ? (st === 'absent' ? 'no pay' : 'for the day') : 'per day'}</small>${l.due > 0 ? `<small class="due">Due ${inrK(l.due)}</small>` : ''}</div></div>`;
      }).join('') || empty('No members assigned to this site on this day.', 'users')}</div>
      <div class="two"><div class="stat-card"><small>Wages earned</small><b>${inrK(w.earned)}</b><span>Paid ${inrK(w.paid)}</span></div><div class="stat-card orange"><small>${t('Wages due')}</small><b>${inr(w.due)}</b><span>${t('Advance balance')} ${inr(w.advBal)}</span></div></div>
      ${done ? '' : `<button class="btn primary block" data-go="#/new/worker-payment?site=${p.id}">${icon('rupee', 18)} ${t('Pay Worker')}</button>`}`;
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
  function mrItem(r) {
    const it = r.items[0]; const m = mat(it.mat);
    return `<button class="mat-card" data-act="mr-detail" data-id="${r.id}">${matImg(m.group, m.id)}<span class="mc-main"><b>${esc(m.short)}</b><span>${qtyFmt(it.qty, it.unit)}</span><span class="li-meta">${icon('clock', 12)} ${dFmt(r.date)} · ${esc(proj(r.pid)?.name || '')}${pendingTag(r.id)}</span></span><span class="mc-amt">${inr(r.amount)}${icon('chevron', 16)}</span></button>`;
  }
  function vMaterials() {
    const groups = [['All', t('All')], ['Cement', t('Cement')], ['Sand', t('Sand')], ['Steel', t('Steel')], ['Bricks', t('Bricks')], ['Metal', t('Metal')], ['Tiles', t('Tiles')], ['Wood', t('Wood')]].concat(SEED.materials.some((m) => m.group === 'Other') ? [['Other', t('Other')]] : []);
    const q = ui.matQuery.trim().toLowerCase();
    const list = db.materialReceipts.filter((r) => (!ui.matSite || r.pid === ui.matSite) && (ui.matGroup === 'All' || mat(r.items[0].mat).group === ui.matGroup)
      && (!q || [mat(r.items[0].mat).name, supplier(r.sid).name, r.invoice, proj(r.pid)?.name].join(' ').toLowerCase().includes(q))).slice().reverse();
    const units = [...new Set(list.map((r) => r.items[0].unit))];
    const qty = units.length === 1 ? sum(list, (r) => r.items[0].qty) : null;
    return {
      nav: 'more', html: `${topbar(t('Materials'), { actions: `<button class="icon-btn w" data-act="mat-search" aria-label="${t('Search')}">${icon('search')}</button>` })}
      <div class="body">${ui.matSearch || q ? `<label class="search">${icon('search', 18)}<input type="search" data-bind="matQuery" value="${esc(ui.matQuery)}" placeholder="Material, supplier, invoice…" aria-label="Search materials"></label>` : ''}
      ${chips('mat-group', groups, ui.matGroup)}
      <div class="row between filter-row">${sel('matSite', siteOptions(true), ui.matSite, 'data-bind="matSite" aria-label="Filter by site" class="mini"')}<span class="muted small">${list.length} receipts · ${inr(sum(list, (r) => r.amount))}${qty !== null ? ' · ' + qtyFmt(qty, units[0]) : ''}</span></div>
      <div class="mat-list">${list.slice(0, ui.matLimit).map(mrItem).join('') || empty('No material receipts match.')}</div>
      ${list.length > ui.matLimit ? `<button class="btn ghost block" data-act="mat-more">Show more (${list.length - ui.matLimit})</button>` : ''}
      <div class="sticky-cta"><button class="btn green block" data-go="#/new/material${ui.matSite ? '?site=' + ui.matSite : ''}">${icon('plus', 20)} ${t('Add Material Receipt')}</button></div></div>`,
    };
  }
  function mrDetail(id) {
    const r = db.materialReceipts.find((x) => x.id === id); if (!r) return;
    const it = r.items[0]; const m = mat(it.mat);
    openSheet(`<div class="row gap12">${matImg(m.group, m.id)}<div><b class="big">${esc(m.name)}</b><p class="muted">${qtyFmt(it.qty, it.unit)} @ ${inr(it.rate)}/${it.unit === 'Nos' ? 'no' : it.unit === 'Bags' ? 'bag' : it.unit}</p></div></div>
      ${kv([[t('Site'), `<a href="#/site/${r.pid}/materials">${esc(proj(r.pid).name)}</a>`], [t('Supplier'), `<a href="#/supplier/${r.sid}">${esc(supplier(r.sid).name)}</a>`], [t('Date'), dFmt(r.date)], ['Invoice no.', esc(r.invoice || '—')], ['Vehicle', esc(r.vehicle || '—')], [t('Amount'), inr(r.amount), 'tot']])}
      ${r.attachment ? `<img class="att" src="${r.attachment}" alt="Attached bill">` : `<p class="muted small">${icon('image', 14)} No bill photo attached.</p>`}${pendingTag(r.id)}`, { title: 'Material receipt' });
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
    const kindL = { supplier: 'Supplier payment', salary: 'Wages', advance: 'Salary advance', expense: 'Expense' }[p.kind];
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
      ${p.common ? '' : `<div class="card">${sectionHead(t('Whose Fund'), `<button class="link" data-act="edit-alloc" data-id="${p.id}">${icon('edit', 14)} Edit</button>`)}
        ${(p.funding || []).map((f, i) => `<div class="alloc-r"><i style="background:${SPLIT_COLORS[i % SPLIT_COLORS.length]}"></i><span>${esc(person(f.person).name)}</span><b>${inr(f.amount)}</b><em>${pct(f.amount, p.amount)}%</em></div>`).join('')}
        ${p.paidBy && !(p.funding || []).some((f) => f.person === p.paidBy) ? `<p class="note">${icon('info', 14)} Paid by ${esc(person(p.paidBy).name)} using another person's fund.</p>` : ''}</div>`}
      ${p.attachment ? `<div class="card"><img class="att" src="${p.attachment}" alt="Attached receipt"></div>` : ''}</div>`,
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
      <div class="card list">${list.map((w, i) => `<button class="li" data-go="#/worker/${w.id}">${wface(w, 46)}<span class="li-main"><b>${esc(w.name)}</b><span>${t('Daily Wage')}: ${inr(w.wage)}</span><span class="li-meta">${esc(w.trade)} · ${currentSite(w.id) ? esc(proj(currentSite(w.id)).name) : 'Not assigned'}${pendingTag(w.id)}</span></span>${currentSite(w.id) ? statusPill(statuses[i]) : ''}</button>`).join('') || empty('No workers found.', 'users')}</div>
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
      <div class="card w-head"><label class="w-photo-edit" title="${w.photo ? 'Change photo' : 'Add photo'}">${wface(w, 64)}<span class="wpe-ic">${icon('camera', 14)}</span><input type="file" accept="image/*" data-wphoto="${w.id}" aria-label="${w.photo ? 'Change photo' : 'Add photo'}"></label><div><h2>${esc(w.name)}</h2><p class="muted">${esc(w.trade)} · ${inr(w.wage)}/day</p><p class="muted small">${icon('pin', 12)} ${esc(w.from || '')} · Joined ${dFmt(w.joined)}</p>
        <p class="small">${cs ? `Working at <a href="#/site/${cs}/labour">${esc(proj(cs).name)}</a>` : 'Not assigned to a site'}</p></div>
        ${w.phone ? `<a class="icon-btn call" href="tel:${w.phone.replace(/\s/g, '')}" aria-label="Call ${esc(w.name)}">${icon('phone', 18)}</a>` : ''}</div>
      <div class="grid3"><div class="mini-s"><small>Days worked</small><b>${num(all.days, 1)}</b></div><div class="mini-s"><small>${t('Earned')}</small><b>${inrK(all.earned)}</b></div><div class="mini-s"><small>${t('Paid')}</small><b>${inrK(all.salary + all.advances)}</b></div>
        <div class="mini-s"><small>${t('Advance')} given</small><b>${inr(all.advances)}</b></div><div class="mini-s o"><small>${t('Advance balance')}</small><b>${inr(all.advBal)}</b></div><div class="mini-s r"><small>${t('Wages due')}</small><b>${inr(all.due)}</b></div></div>
      <div class="two">${cs ? `<button class="btn primary" data-go="#/new/worker-payment?worker=${id}&kind=salary">${t('Pay Worker')}</button><button class="btn ghost" data-go="#/new/worker-payment?worker=${id}&kind=advance">Give ${t('Advance')}</button>` : ''}</div>
      ${chips('worker-tab', [['att', 'Attendance'], ['pay', 'Payments']], ui.workerTab)}
      ${ui.workerTab === 'att' ? `<div class="card"><div class="row between">${sel('workerMonth', months.map((x) => [x, mLabel(x)]), m, 'data-bind="workerMonth" class="mini" aria-label="Month"')}<span class="small muted">${num(sum(att, (a) => (a.status === 'present' ? 1 : a.status === 'half' ? 0.5 : 0)), 1)} days · ${inr(sum(att, (a) => a.wage))}</span></div>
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
    const ledger = [...bills.map((b) => ({ date: b.date, ts: b._ts, d: b.amount, c: 0, label: `${mat(b.items[0].mat).short} ${qtyFmt(b.items[0].qty, b.items[0].unit)} · ${b.invoice}`, pid: b.pid, id: b.id, act: 'mr-detail' })),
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
      <div class="card list">${rows.map(({ p, rc, us }) => `<button class="li" data-go="#/person/${p.id}">${face(p.name, 42)}<span class="li-main"><b>${esc(p.name)}</b><span>${esc(p.role)} · ${t('Received')} ${inrK(rc)}</span>${bar(pct(us, rc), '', true)}</span><span class="li-amt"><small>${t('Balance')}</small>${inr(rc - us)}</span></button>`).join('')}</div></div>`,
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
    ['Cement', 'Portland Cement Bags.jpg', 'KVDP', 'Public domain', ''],
    ['M-Sand', 'M-Sand in Salem.jpg', 'Thamizhpparithi Maari', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0'],
    ['P-Sand', 'Sand heap.JPG', 'Bhaskaranaidu', 'Public domain', ''],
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
  function vNotifications() {
    return { nav: 'more', html: `${topbar(t('Notifications'))}<div class="body"><div class="card list">${notifications().map((n) => `<button class="li" data-go="${n.go}"><span class="li-ic tone-${n.tone}">${icon(n.icon, 20)}</span><span class="li-main"><b>${esc(n.title)}</b><span>${esc(n.body)}</span></span></button>`).join('') || empty('All clear.', 'bell')}</div></div>` };
  }
  function vActivity() {
    const items = activity(null, ui.actLimit);
    return { nav: 'more', html: `${topbar(t('Recent Activity'))}<div class="body"><div class="card list">${items.map(actItem).join('')}</div><button class="btn ghost block" data-act="act-more">Show more</button></div>` };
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
  const attachField = () => `<div class="field"><span class="lbl">${t('Attach bill')}</span><label class="attach">${icon('camera', 20)}<span>Take photo or choose file</span><input type="file" accept="image/*" capture="environment" data-attach></label><input type="hidden" name="attachment"><img class="att-prev" alt="Attached bill preview" hidden></div>`;
  const fundingSection = () => `<fieldset class="fs"><legend>${t('Whose Fund')}</legend><div data-funding>${fundingHtml()}</div></fieldset>`;

  function fMaterial(q) {
    const pid = q.site || (activeProjects()[0] || {}).id; const m0 = SEED.materials[0];
    fstate = { kind: 'material' }; initFunding(pid, 0);
    return formShell(t('Add Material Receipt'), 'material', `
      ${field(t('Site'), sel('pid', siteOptions(false, true), pid, 'required'))}
      ${selAdd(t('Material'), 'mat', SEED.materials.map((m) => [m.id, `${m.name} (${m.unit})`]), m0.id, 'mat-add', t('Add new material'))}
      ${supplierField(m0.supplier)}
      <div class="two">${field(t('Date'), inp('date', 'date', today(), `max="${TODAY}" required`))}${field(t('Quantity') + ' <span data-out="unit">(' + m0.unit + ')</span>', inp('qty', 'number', '', 'min="0" step="any" inputmode="decimal" required'))}</div>
      <div class="two">${field(t('Rate') + ' (₹)', inp('rate', 'number', SEED.rateOn(m0.id, TODAY), 'min="0" step="any" inputmode="decimal" required'), 'Current market rate')}${field(t('Amount') + ' (₹)', inp('amount', 'number', '', 'min="1" step="any" inputmode="decimal" required'))}</div>
      <p class="hint amt-hint" data-out="amthint">Amount = quantity × rate, filled in for you</p>
      <div class="two">${field('Invoice no.', inp('invoice', 'text', '', 'autocomplete="off"'))}${field('Vehicle no.', inp('vehicle', 'text', '', 'placeholder="KL-02 AB 1234" autocomplete="off"'))}</div>
      ${attachField()}
      <label class="switch-row"><span><b>Paid now</b><small>Record the payment to the supplier as well</small></span><input type="checkbox" class="switch" name="paidNow"></label>
      <div data-paidnow hidden>${field(t('Payment mode'), sel('mode', MODES, 'UPI'))}${fundingSection()}</div>`);
  }
  const MAT_UNITS = ['Nos', 'Bags', 'cft', 'kg', 'Tonne', 'sqft', 'sqm', 'Metre', 'Feet', 'Litre', 'Load', 'Box', 'Set'];
  function fExpense(q) {
    const pid = q.site || (activeProjects()[0] || {}).id;
    fstate = { kind: 'expense' };
    const others = SEED.categories.filter((ct) => !['transport', 'materials', 'labour'].includes(ct.id));
    const cats = [['transport', catName('transport')]].concat(others.map((ct) => [ct.id, catName(ct.id)]), [['materials', 'Materials (cash purchase)'], ['labour', 'Labour (contract work)']]);
    return formShell(t('Add Expense'), 'expense', `
      ${field(t('Site') + ' *', sel('pid', siteOptions(false, true), pid))}
      ${selAdd(t('Expense category') + ' *', 'cat', cats, q.cat || 'transport', 'cat-add', t('Add new category'))}
      <div data-tr>${field(t('Equipment / vehicle') + ' *', `<input name="vehicle" type="text" autocomplete="off" maxlength="80" placeholder="e.g. Tipper lorry, JCB backhoe loader">`, 'Type the equipment or vehicle used')}</div>
      <div data-ntr hidden>${field(t('Description') + ' *', inp('desc', 'text', '', 'placeholder="e.g. KSEB electricity bill (site)"'))}</div>
      <div class="two">${field(t('Date') + ' *', inp('date', 'date', today(), `max="${TODAY}"`))}${field(t('Amount') + ' (₹) *', inp('amount', 'number', '', 'min="1" step="1" inputmode="numeric" required'))}</div>
      ${field(`${t('Paid to / person name')}<span data-trreq> *</span>`, `<input name="paidTo" type="text" autocomplete="off" maxlength="80" placeholder="e.g. Shibu K. (tipper driver)">`, '<span data-out="payhint">Who received the money or did the work</span>', 'key-field')}
      <div data-tr>${field(t('Driver / provider details'), inp('paidToInfo', 'text', '', 'placeholder="Phone, vehicle no. e.g. KL-02 BC 4417 · 94471 30982" autocomplete="off"'))}</div>
      ${field(t('Additional details'), '<textarea name="notes" rows="2" maxlength="500" placeholder="e.g. Debris removal, 3 trips to Kundara"></textarea>')}
      ${field(t('Payment mode'), sel('mode', MODES, 'Cash'))}
      <p class="note" data-out="pfund"></p>${attachField()}`);
  }
  const RC_NOTE_INCOME = 'e.g. Stage: Plastering complete'; const RC_NOTE_LOAN = 'e.g. Additional capital for roof slab, repay by March';
  const INCOME_HINT = 'Money received from the client. Counted as project income.';
  const LOAN_HINT = 'Your own money, or a loan from a partner or another person. Kept separate from client income.';
  // who can appear in "Received from": clients for income, everyone else (owner, partners, others) for loans
  const rcPeople = (type, pid) => {
    const cl = proj(pid) ? proj(pid).client : '';
    const list = type === 'revenue' ? db.people.filter((x) => x.role === 'Client').sort((a, b) => (b.id === cl) - (a.id === cl)) : db.people.filter((x) => x.role !== 'Client');
    return list.map((x) => [x.id, type === 'revenue' ? x.name : `${x.name} (${x.role})`]);
  };
  function fReceipt(q) {
    const pid = q.site || (activeProjects()[0] || {}).id; const cl = proj(pid) ? proj(pid).client : '';
    const type = q.type === 'investment' ? 'investment' : 'revenue'; const loan = type === 'investment';
    fstate = { kind: 'receipt' };
    return formShell(t('Receive Funds'), 'receipt', `
      ${field(t('Site'), sel('pid', siteOptions(false, true), pid))}
      <div class="field"><span class="lbl">${t('Type')}</span><div class="seg" data-radio="type"><button type="button" class="${loan ? '' : 'on'}" data-act="radio" data-v="revenue">${t('Client Income')}</button><button type="button" class="${loan ? 'on' : ''}" data-act="radio" data-v="investment">${t('Loan / own money')}</button></div><input type="hidden" name="type" value="${type}"><span class="hint" data-out="typehint">${loan ? LOAN_HINT : INCOME_HINT}</span></div>
      ${field(`<span data-out="fromlbl">${loan ? t('Lent by') : t('Client')}</span>`, sel('person', rcPeople(type, pid), loan ? 'p1' : cl), `<a href="#/new/person">+ ${t('Add Person')}</a>`)}
      <div class="two">${field(t('Date'), inp('date', 'date', today(), `max="${TODAY}"`))}${field(t('Amount') + ' (₹)', inp('amount', 'number', '', 'min="1" step="1" inputmode="numeric" required'))}</div>
      <div class="two">${field(t('Payment mode'), sel('mode', MODES, 'Bank Transfer'))}${field('Reference / UTR', inp('ref', 'text', '', 'autocomplete="off"'))}</div>
      ${field(t('Notes'), `<textarea name="note" rows="3" maxlength="500" placeholder="${loan ? RC_NOTE_LOAN : RC_NOTE_INCOME}"></textarea>`)}`);
  }
  function fSupplierPay(q) {
    const sid = q.supplier || db.suppliers[0].id;
    const sites = db.projects.map((p) => ({ p, due: supplierStats(sid, p.id).due })).filter((x) => x.due > 0).sort((a, b) => b.due - a.due);
    const pid = q.site || (sites[0] ? sites[0].p.id : activeProjects()[0].id);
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
    const pid = currentSite(wid) || activeProjects()[0].id; const l = workerLedger(wid, pid);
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
      ${field(t('Description'), inp('desc', 'text', kind === 'advance' ? '' : `Wages up to ${dFmt(TODAY)}`, 'placeholder="Reason"'))}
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
      ${field(t('Site / project name') + ' *', inp('name', 'text', p ? p.name : '', 'required maxlength="80" placeholder="e.g. Sea Breeze Villa" autocomplete="off"'))}
      ${field(t('Site location') + ' *', inp('location', 'text', p ? p.location : '', 'placeholder="e.g. Kottiyam, Kollam" required autocomplete="off"'), 'Village / town and district')}
      ${field(t('Area (sq ft)') + ' *', inp('area', 'number', p && p.area ? p.area : '', 'min="1" step="1" inputmode="numeric" required placeholder="e.g. 2450"'), 'Built-up area of the building')}
      ${field(t('Project description / other details'), `<textarea name="desc" rows="3" maxlength="1000" placeholder="e.g. G+1 house, 4 BHK, 2,450 sqft, pile foundation, plot 12 cents">${esc(p ? p.desc || '' : '')}</textarea>`)}
      <div class="two">${field(t('Start date') + ' *', inp('start', 'date', p ? p.start : TODAY, 'required'))}${field(t('Expected end date') + ' *', inp('expectedEnd', 'date', p ? p.expectedEnd : '', 'required'))}</div>
      ${field(t('Total project budget') + ' (₹) *', inp('budget', 'number', p ? p.budget : '', 'min="1" step="1" inputmode="numeric" required placeholder="e.g. 4500000"'), '<span data-out="blakh">Estimated cost of the whole project</span>')}
      </fieldset>
      <details class="fs bud-fs"${id ? ' open' : ''}><summary>${t('Budget by category (optional)')}</summary><div class="sub-fs"><div class="cat-list" data-catlist>${SEED.categories.map((ct) => catField(ct, b)).join('')}</div><button type="button" class="add-cat" data-act="cat-add">${icon('plus', 18)} ${t('Add budget category')}</button><p class="hint" data-out="bsum"></p><button type="button" class="mini-btn" data-act="auto-split">Auto-split from budget</button><p class="hint">Categories left blank share the rest of the budget in typical Kerala house proportions.</p></div>
      </details>
      <fieldset class="fs"><legend>${icon('user', 16)} ${t('Client details')}</legend>
      ${selAdd(t('Client') + ' *', 'client', [['', t('Select a client…')]].concat(clients.map((x) => [x.id, x.name])), cl ? cl.id : '', 'client-add', t('Add new client'), '<span data-out="clhint">Choose a client, or tap + to add a new one</span>', 'required')}
      ${field(t('Client phone number') + ' *', inp('cphone', 'tel', cl ? cl.phone || '' : '', 'inputmode="tel" autocomplete="off" placeholder="e.g. 94471 23456" required'))}
      ${field(t('Client address'), `<textarea name="caddress" rows="2" maxlength="300" placeholder="House name, street, place, PIN">${esc(cl ? cl.address || cl.place || '' : '')}</textarea>`)}
      ${field(t('Additional client details'), `<textarea name="cnotes" rows="2" maxlength="500" placeholder="e.g. email, alternate number, PAN, who referred them">${esc(cl ? cl.notes || '' : '')}</textarea>`)}
      </fieldset>
      <fieldset class="fs"><legend>${icon('file', 16)} ${t('Documents')}</legend>
      <p class="hint">${t('Signed contract pages, approved plans, permits. Photos are compressed on this phone before upload and stay sharp enough to read and print.')}</p>
      ${saved ? `<p class="hint">${saved} ${saved === 1 ? 'document is' : 'documents are'} already saved. <a href="#/site/${id}/docs">Open Documents</a> to view or remove them.</p>` : ''}
      ${docPickers('form')}
      <div data-docdraft>${docDraftHtml()}</div>
      </fieldset>
      ${id ? `<fieldset class="fs"><legend>${t('Status')}</legend>${field(t('Status'), sel('status', [['active', t('Active')], ['completed', t('Completed')]], p.status), 'Mark the site Completed when the work is handed over. Its final profit and loss is then shown.')}</fieldset>` : ''}`, id ? t('Save') : t('Create site'));
  }
  function fWorker(q = {}) {
    const fixed = proj(q.site); // opened from a site: the worker joins that site
    fstate = { kind: 'worker' };
    return formShell(t('Add Worker'), 'worker', `${field(t('Name') + ' *', inp('name', 'text', '', 'required autocomplete="off"'))}
      <div class="two">${field('Trade', sel('trade', ['Mason', 'Head Mason', 'Helper', 'Carpenter', 'Bar Bender', 'Painter', 'Tiles Worker', 'Plumber', 'Electrician'].map((x) => [x, x]), 'Helper'))}${field(t('Daily Wage') + ' (₹)', inp('wage', 'number', '900', 'min="1" inputmode="numeric" required'))}</div>
      <div class="two">${field('Phone', inp('phone', 'tel', '', 'inputmode="tel" pattern="[0-9 ]{10,12}"'))}${field('Home town', inp('from', 'text', ''))}</div>
      ${fixed ? `<div class="field"><span class="lbl">${t('Site')}</span><div class="fixed-site">${icon('sites', 16)}<b>${esc(fixed.name)}</b></div><input type="hidden" name="pid" value="${fixed.id}"></div>` : field('Assign to site', sel('pid', siteOptions(false, true), activeProjects()[0].id))}
      <div class="field"><span class="lbl">${t('Photo')}</span><label class="attach wp-attach"><img class="wp-prev" alt="" hidden>${icon('camera', 20)}<span>Take photo or choose file (optional)</span><input type="file" accept="image/*" capture="user" data-wphoto=""></label><input type="hidden" name="photo"></div>`);
  }
  function fSupplier(q = {}) {
    fstate = { kind: 'supplier' };
    const from = q.return && drafts.get(returnHash) ? { material: t('Add Material Receipt'), 'supplier-payment': t('Pay Supplier') }[drafts.get(returnHash).form] : '';
    return formShell(t('Add Supplier'), 'supplier', `${from ? `<p class="note">${icon('info', 14)} After saving you go back to <b>${esc(from)}</b> with this supplier selected. Nothing you entered there is lost.</p>` : ''}
      ${field('Business name *', inp('name', 'text', '', 'required autocomplete="off" placeholder="e.g. Sree Durga Hardwares"'))}
      <div class="two">${field('Contact person', inp('contact', 'text', '', 'autocomplete="off"'))}${field('Phone *', inp('phone', 'tel', '', 'inputmode="tel" required autocomplete="off" placeholder="94471 23456"'))}</div>
      ${field('Address *', inp('address', 'text', '', 'required placeholder="Place, district"'))}${field('GSTIN', inp('gstin', 'text', '', 'placeholder="32ABCDE1234F1Z5" maxlength="15" style="text-transform:uppercase"'), 'Optional. 15 characters; Kerala GSTINs start with 32.')}
      ${field('Supplies', inp('deals', 'text', '', 'placeholder="e.g. Cement, steel"'))}`, q.return ? 'Save & go back' : t('Save'));
  }
  function fPerson() {
    fstate = { kind: 'person' };
    return formShell(t('Add Person'), 'person', `${field('Name', inp('name', 'text', '', 'required'))}${field('Role', sel('role', [['Partner', 'Partner (lends money)'], ['Client', 'Client'], ['Other', 'Other']], 'Partner'))}
      <div class="two">${field('Phone', inp('phone', 'tel', '', 'inputmode="tel"'))}${field('Place', inp('place', 'text', ''))}</div>`);
  }
  // Site → Wages: every worker on the site for one day, marked Present / Half Day / Absent, with the pay for each
  // Site → Wages: every worker on the site for one day, with a box to type the wages paid for that day
  function fWages(q) {
    const p = proj(q.site) || activeProjects()[0]; if (!p) return vNotFound();
    const done = p.status === 'completed'; const last = done ? p.actualEnd : TODAY;
    const date = q.date && q.date >= p.start && q.date <= last ? q.date : last;
    const crew = crewOn(p.id, date);
    fstate = { kind: 'wages', pid: p.id, date };
    return formShell(t('Daily Wages'), 'wages', `
      <div class="card wg-head"><small>${t('Daily Wages')} – ${t('Site')}</small><b>${esc(p.name)}</b>
        <label class="wg-date">${icon('calendar', 16)}<span><small>${t('Date')}</small><b>${dFmt(date)}${date === TODAY ? ` · ${t('Today')}` : ''}</b></span>${icon('chevron', 14)}<input type="date" name="date" value="${date}" min="${p.start}" max="${last}" data-act-change="wages-reload" aria-label="${t('Date')}"></label>
        <input type="hidden" name="pid" value="${p.id}">
        <span class="wg-count">${crew.length} ${crew.length === 1 ? t('Worker') : t('Workers')}</span></div>
      <div class="wg-list">${crew.map((w) => { const a = attOn(w.id, p.id, date);
        return `<div class="card wg-row" data-w="${w.id}">${wface(w, 48)}<span class="wg-who"><b>${esc(w.name)}</b><small>${esc(w.trade)}</small><small>${inr(w.wage)} / ${t('day')}</small></span>
          <label class="wg-amt"><span>₹</span><input type="number" name="w_${w.id}" value="${a ? a.wage : ''}" min="0" step="1" inputmode="numeric" placeholder="${w.wage}" aria-label="${t('Wages')} – ${esc(w.name)}"></label></div>`; }).join('') || `<div class="card">${empty('No workers are assigned to this site on this day.', 'users')}</div>`}</div>
      ${crew.length ? `<div class="card wg-total"><div class="wg-tl"><span data-out="wgcount"></span><b>${t('Total wages for the day')}</b></div><b class="wg-sum" data-out="wagesum">₹0</b></div>` : ''}`, t('Save Wages'));
  }
  // Site → Add Workers (pop-up): pick workers from the pool (everyone not on this site today) and add them to this site
  function addWorkersSheet(pid) {
    const p = proj(pid); if (!p) return;
    const title = `${t('Add Workers')} – ${esc(p.name)}`;
    if (p.status === 'completed') return openSheet(`<p class="small muted">${t('This site is completed. Workers can only be added to active sites.')}</p>`, { title });
    const here = new Set(crewOn(p.id, TODAY).map((w) => w.id));
    const pool = db.workers.filter((w) => !here.has(w.id)).map((w) => ({ w, at: currentSite(w.id) }))
      .sort((a, b) => (!!a.at - !!b.at) || a.w.name.localeCompare(b.w.name));
    openSheet(`<form class="form" data-sheet="pool" novalidate><input type="hidden" name="pid" value="${p.id}">
      <p class="small muted pool-sub">${here.size} ${here.size === 1 ? t('worker') : t('workers')} ${t('already on this site')}. ${t('Tick the workers to add.')}</p>
      <button type="button" class="pool-new" data-go="#/new/worker?site=${p.id}">${icon('plus', 18)}<span><b>${t('New worker')}</b><small>${t('Not in the list? Add a new worker to this site')}</small></span>${icon('chevron', 14)}</button>
      ${pool.length ? `<label class="search pool-search">${icon('search', 18)}<input type="search" name="pq" placeholder="${t('Search by name or trade')}" autocomplete="off" enterkeyhint="search"></label>
      <div class="pool-list">${pool.map(({ w, at }) => `<label class="card pool-row" data-name="${esc((w.name + ' ' + w.trade).toLowerCase())}">${wface(w, 44)}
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
  function wagesSummary() {
    const rows = [...document.querySelectorAll('.wg-row')]; if (!rows.length) return;
    let tot = 0; let n = 0;
    rows.forEach((row) => { const v = row.querySelector('input').value; const has = v !== '' && +v >= 0; row.dataset.st = has ? (+v > 0 ? 'paid' : 'zero') : 'none'; if (has) { n++; tot += Math.round(+v); } });
    document.querySelector('[data-out="wagesum"]').textContent = inr(tot);
    document.querySelector('[data-out="wgcount"]').textContent = `${n} of ${rows.length} ${t('entered')}`;
  }


  // form behaviour: live updates
  const FORM_UPDATE = {
    receipt(f, el) { if (el && el.name === 'pid') FORM_RADIO.receipt(f, f.type.value); },
    wages() { wagesSummary(); },
    material(f, el) {
      const m = mat(f.mat.value);
      if (el && el.name === 'mat') { f.sid.value = m.supplier; f.rate.value = SEED.rateOn(m.id, f.date.value || TODAY); f.querySelector('[data-out="unit"]').textContent = `(${m.unit})`; }
      if (el && el.name === 'date') f.rate.value = SEED.rateOn(m.id, f.date.value || TODAY);
      const qty = +f.qty.value || 0; const rate = +f.rate.value || 0; const calc = Math.round(qty * rate);
      if (el && el.name === 'amount') fstate.amtManual = f.amount.value !== '' && Math.round(+f.amount.value) !== calc;
      else if (!fstate.amtManual) f.amount.value = calc || '';
      const amt = Math.round(+f.amount.value || 0);
      f.querySelector('[data-out="amthint"]').innerHTML = fstate.amtManual ? `${icon('edit', 13)} Changed by you. Quantity × rate is ${inr(calc)}. <button type="button" class="link" data-act="amt-auto">Use ${inr(calc)}</button>` : calc ? `${icon('check', 13)} ${num(qty)} × ${inr(rate)} = <b>${inr(calc)}</b> · you can change it` : 'Amount = quantity × rate, filled in for you';
      f.querySelector('[data-paidnow]').hidden = !f.paidNow.checked;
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
    receipt(f, v) {
      if (v) f.type.value = v; const type = f.type.value; const loan = type !== 'revenue';
      f.querySelector('[data-out="typehint"]').textContent = loan ? LOAN_HINT : INCOME_HINT;
      f.querySelector('[data-out="fromlbl"]').textContent = loan ? t('Lent by') : t('Client');
      f.note.placeholder = loan ? RC_NOTE_LOAN : RC_NOTE_INCOME;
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
      const err = required(f, ['pid', 'mat', 'sid', 'date', 'qty', 'rate']); if (err) return formError(f, err);
      const qty = +f.qty.value; const rate = +f.rate.value; if (qty <= 0 || rate <= 0) return formError(f, 'Quantity and rate must be more than zero.');
      const m = mat(f.mat.value); const amount = Math.round(+f.amount.value || 0); if (amount <= 0) return formError(f, 'Enter the amount.');
      if (f.paidNow.checked) { fstate.funding.amount = amount; const a = allocation(); if (a.error) return formError(f, a.error); }
      const rec = addRec('materialReceipts', { id: newId('MR'), pid: f.pid.value, sid: f.sid.value, date: f.date.value, invoice: f.invoice.value.trim(), vehicle: f.vehicle.value.trim().toUpperCase(), items: [{ mat: m.id, qty, unit: m.unit, rate, amount }], amount, attachment: f.attachment.value || undefined });
      if (f.paidNow.checked) { const pay = { id: newId('PY'), pid: rec.pid, date: rec.date, amount, kind: 'supplier', cat: 'materials', sid: rec.sid, desc: `Payment to ${supplier(rec.sid).name} – ${rec.invoice || m.short}`, mode: f.mode.value }; saveFunding(pay); addRec('payments', pay); }
      commit(`Material receipt – ${m.short} ${qtyFmt(qty, m.unit)}, ${proj(rec.pid).name}`); done('Material receipt saved');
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
      const fields = { name: f.name.value.trim(), location: f.location.value.trim(), desc: f.desc.value.trim(), area: Math.round(+f.area.value || 0), client: c.id, start: f.start.value, expectedEnd: f.expectedEnd.value, budget };
      const editing = fstate.id; const pid = editing || newId('P');
      const docs = (fstate.docs || []).filter((d) => d.res).map((d) => docRecord(pid, d));
      docs.forEach((d) => touched.push(d.id));
      const nd = docs.length ? ` (${docs.length} ${docs.length === 1 ? 'document' : 'documents'})` : '';
      if (editing) {
        fields.status = f.status.value; fields.actualEnd = fields.status === 'completed' ? (proj(editing).actualEnd || TODAY) : null;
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
    // one record per worker per site per day; the day counts as full / half / none from the amount against the daily wage
    wages(f) {
      const pid = f.pid.value; const date = f.date.value; let n = 0; let tot = 0;
      for (const w of crewOn(pid, date)) {
        const raw = f['w_' + w.id].value.trim(); const ex = attOn(w.id, pid, date);
        if (raw === '' && !ex) continue;
        if (raw !== '' && !(+raw >= 0)) return formError(f, `Enter a valid amount for ${w.name}.`);
        const wage = raw === '' ? 0 : Math.round(+raw);
        const status = wage <= 0 ? 'absent' : wage >= w.wage ? 'present' : 'half';
        if (ex) { if (ex.wage !== wage || ex.status !== status) editRec('attendance', ex.id, { status, wage }); } else addRec('attendance', { id: newId('AT'), pid, wid: w.id, date, status, wage });
        n++; tot += wage;
      }
      if (!n) return formError(f, 'Enter the wages for at least one worker.');
      commit(`Wages – ${proj(pid).name}, ${dFmt(date)} (${n} workers, ${inr(tot)})`); done('Wages saved');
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
      R.summary = [['Site', `${p.name}, ${p.location}`], ['Client', person(p.client).name], ['Status', `${p.status === 'completed' ? 'Completed ' + dFmt(p.actualEnd) : 'Active'}`], ['Start', dFmt(p.start)],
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
        R.sections.push({ name: 'Site-wise', cols: ['Site', 'Days', 'Earned', 'Wages paid', 'Advances', 'Recovered', 'Advance balance', 'Wages due'], rows: db.projects.map((p) => ({ p, l: workerLedger(w.id, p.id) })).filter((x) => x.l.earned || x.l.advances).map(({ p, l }) => [p.name, l.days, l.earned, l.salary, l.advances, l.recovered, l.advBal, l.due]) });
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
      R.sections.push({ name: 'Payments', cols: ['Date', 'Site', 'Category', 'Details', 'Paid to', 'Mode', 'Amount'], rows: byP('payments', pid).filter((x) => inRange(x.date, pr.cur)).map((x) => [dFmt(x.date), proj(x.pid).name, cat(x.cat).en, x.desc || '', x.kind === 'supplier' ? supplier(x.sid).name : x.wid ? worker(x.wid).name : x.paidTo || '', x.mode, x.amount]) });
    }
    return R;
  }
  function workerSection(pid) {
    const rows = [];
    for (const w of db.workers) for (const p of db.projects) { if (pid && p.id !== pid) continue; const l = workerLedger(w.id, p.id); if (l.earned || l.advances) rows.push([w.name, w.trade, p.name, w.wage, l.days, l.earned, l.salary, l.advances, l.recovered, l.advBal, l.due]); }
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
    fab: () => openSheet(`<div class="qa qa-sheet">
      <button data-go="#/new/site"><span class="qa-ic navy">${icon('sites', 24)}</span>${t('Add Site')}</button><button data-go="#/new/receipt"><span class="qa-ic green">${icon('rupee', 24)}</span>${t('Receive Funds')}</button>
      <button data-go="#/new/expense"><span class="qa-ic blue">${icon('receipt', 24)}</span>${t('Add Expense')}</button><button data-go="#/new/material"><span class="qa-ic orange">${icon('cart', 24)}</span>${t('Add Material')}</button>
      <button data-go="#/new/supplier-payment"><span class="qa-ic green">${icon('truck', 24)}</span>${t('Pay Supplier')}</button>
      <button data-act="workers-pick"><span class="qa-ic teal">${icon('hardhat', 24)}</span>${t('Add Workers')}</button><button data-act="wages-pick"><span class="qa-ic purple">${icon('users', 24)}</span>${t('Wages')}</button></div>`, { title: t('Quick Actions') }),
    'close-sheet': () => closeSheet(),
    // Wages from Home or the + menu: choose the site first (straight in when there is only one active site)
    'wages-pick': (el) => {
      const sites = activeProjects(); if (el.dataset.site || sites.length === 1) return go(`#/wages?site=${el.dataset.site || sites[0].id}`);
      if (!sites.length) return toast('No active sites');
      openSheet(`<div class="card list flat">${sites.map((p) => { const n = crewOn(p.id, TODAY).length; const marked = byP('attendance', p.id).some((a) => a.date === TODAY);
        return `<button class="li" data-go="#/wages?site=${p.id}"><span class="li-ic tone-purple">${icon('sites', 20)}</span><span class="li-main"><b>${esc(p.name)}</b><span>${n} ${n === 1 ? t('Worker') : t('Workers')} · ${esc(p.location)}</span></span>${n ? (marked ? `<span class="spill ok"><i></i>${t('Entered')}</span>` : `<span class="spill nm"><i></i>${t('Not entered')}</span>`) : ''}</button>`; }).join('')}</div>`, { title: `${t('Wages')} – ${t('Choose site')}` });
    },
    // Quick Actions → Add Workers: choose the site first, then the same pop-up as the site page
    'workers-pick': () => {
      const sites = activeProjects(); if (!sites.length) return toast('No active sites');
      if (sites.length === 1) return addWorkersSheet(sites[0].id);
      openSheet(`<p class="small muted pool-sub">${t('Choose the site to add workers to.')}</p><div class="card list flat">${sites.map((p) => { const n = crewOn(p.id, TODAY).length;
        return `<button class="li" data-act="add-workers" data-site="${p.id}"><span class="li-ic tone-teal">${icon('sites', 20)}</span><span class="li-main"><b>${esc(p.name)}</b><span>${n} ${n === 1 ? t('Worker') : t('Workers')} · ${esc(p.location)}</span></span>${icon('chevron', 18, 'muted')}</button>`; }).join('')}</div>`, { title: `${t('Add Workers')} – ${t('Choose site')}` });
    },
    'funds-tab': (el) => { ui.fundsTabPid = el.dataset.pid; ui.fundsTab = el.dataset.v; render({ keepScroll: true }); },
    'mem-mark': (el) => {
      const { pid, d: date, w: wid, v: status } = el.dataset; const w = worker(wid); const wage = status === 'present' ? w.wage : 0;
      const ex = attOn(wid, pid, date); if (ex && ex.status === status) return;
      if (ex) editRec('attendance', ex.id, { status, wage }); else addRec('attendance', { id: newId('AT'), pid, wid, date, status, wage });
      ui.memPid = pid; ui.memDate = date; commit(`Attendance – ${w.name} ${status}, ${dFmt(date)}`); render({ keepScroll: true });
    },
    'mem-all': (el) => {
      const { pid, d: date } = el.dataset; let n = 0;
      for (const w of crewOn(pid, date)) if (!attOn(w.id, pid, date)) { addRec('attendance', { id: newId('AT'), pid, wid: w.id, date, status: 'present', wage: w.wage }); n++; }
      ui.memPid = pid; ui.memDate = date; commit(`Attendance – ${proj(pid).name}, ${dFmt(date)} (${n} present)`); toast(`${n} marked present`); render({ keepScroll: true });
    },
    'mem-day': (el) => { const p = proj(el.dataset.pid); const last = p.status === 'completed' ? p.actualEnd : TODAY; let d = addDays(el.dataset.d, +el.dataset.v); if (d > last) d = last; if (d < p.start) d = p.start; ui.memPid = p.id; ui.memDate = d; render({ keepScroll: true }); },

    'client-add': () => {
      openSheet(`<form class="form" data-sheet="client" novalidate>
        ${field(t('Client name') + ' *', inp('cname', 'text', '', 'required maxlength="80" autocomplete="off" placeholder="Full name"'))}
        ${field(t('Client phone number') + ' *', inp('cphone', 'tel', '', 'inputmode="tel" autocomplete="off" required placeholder="e.g. 94471 23456"'))}
        ${field(t('Client address'), '<textarea name="caddr" rows="2" maxlength="300" placeholder="House name, street, place, PIN"></textarea>')}
        ${field(t('Additional client details'), '<textarea name="cnotes2" rows="2" maxlength="500" placeholder="e.g. email, alternate number, PAN"></textarea>')}
        <div class="form-err" role="alert"></div>
        <div class="form-actions"><button type="button" class="btn ghost" data-act="close-sheet">${t('Cancel')}</button><button type="submit" class="btn primary">${t('Save client')}</button></div></form>`, { title: t('Add Client'), cls: 'sheet-form' });
      setTimeout(() => { const n = document.querySelector('#sheet [name="cname"]'); if (n) n.focus(); }, 250);
    },
    'add-workers': (el) => addWorkersSheet(el.dataset.site),
    'mat-add': (el) => {
      const f = el.closest('form'); const sid = f && f.sid ? f.sid.value : '';
      const groups = [['Cement', t('Cement')], ['Sand', t('Sand')], ['Metal', t('Metal')], ['Steel', t('Steel')], ['Bricks', t('Bricks')], ['Tiles', t('Tiles')], ['Wood', t('Wood')], ['Other', t('Other')]];
      openSheet(`<form class="form" data-sheet="mat" novalidate>
        ${field(t('Material name') + ' *', inp('mname', 'text', '', 'required maxlength="50" autocomplete="off" placeholder="e.g. White cement, PVC pipe 4 inch"'))}
        <div class="two">${field(t('Unit') + ' *', sel('munit', MAT_UNITS.map((u) => [u, u]), 'Nos'))}${field(t('Rate') + ' (₹) *', inp('mrate', 'number', '', 'required min="0.01" step="any" inputmode="decimal" placeholder="Per unit"'))}</div>
        <div class="two">${field(t('Type'), sel('mgroup', groups, 'Other'))}${field(t('Usual supplier'), sel('msup', db.suppliers.map((x) => [x.id, x.name]), sid))}</div>
        <div class="form-err" role="alert"></div>
        <div class="form-actions"><button type="button" class="btn ghost" data-act="close-sheet">${t('Cancel')}</button><button type="submit" class="btn primary">${t('Add material')}</button></div></form>`, { title: t('Add new material'), cls: 'sheet-form' });
      setTimeout(() => { const n = document.querySelector('#sheet [name="mname"]'); if (n) n.focus(); }, 250);
    },
    'cat-add': (el) => {
      const exp = !!(el && el.closest('form[data-form="expense"]'));
      openSheet(`<form class="form" data-sheet="cat" novalidate>
        ${field(t('Category name') + ' *', inp('catname', 'text', '', 'required maxlength="40" autocomplete="off" placeholder="e.g. Interior works, Landscaping"'), 'Added to the budget of every site and to the expense categories.')}
        <div class="form-err" role="alert"></div>
        <div class="form-actions"><button type="button" class="btn ghost" data-act="close-sheet">${t('Cancel')}</button><button type="submit" class="btn primary">${t('Add category')}</button></div></form>`, { title: exp ? t('Add new category') : t('Add budget category'), cls: 'sheet-form' });
      setTimeout(() => { const n = document.querySelector('#sheet [name="catname"]'); if (n) n.focus(); }, 250);
    },
    'supplier-add': (el) => { saveDraft(el.closest('form')); go('#/new/supplier?return=1'); },
    'amt-auto': (el) => { fstate.amtManual = false; FORM_UPDATE.material(el.closest('form')); },
    'doc-draft-del': (el) => { fstate.docs.splice(+el.dataset.i, 1); refreshDocDraft(); },
    'doc-open': (el) => openViewer(el.dataset.id),
    'viewer-close': () => closeViewer(),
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
    'mat-site': (el) => { ui.matSite = el.dataset.v; ui.matGroup = 'All'; go('#/materials'); },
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
      go(el.dataset.go); return;
    }
    const fn = ACT[el.dataset.act]; if (fn) { e.preventDefault(); fn(el, e); }
  });
  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.dataset.act && ACT[el.dataset.act]) return ACT[el.dataset.act](el, e);
    if (el.dataset.attach !== undefined) return handleAttach(el);
    if (el.dataset.wphoto !== undefined) return handleWorkerPhoto(el);
    if (el.dataset.actChange === 'wages-reload') { const f = el.closest('form'); if (el.value) replaceTo(`#/wages?site=${f.pid.value}&date=${el.value}`); return; }
    if (el.dataset.rdate) { // typing a From / To date switches Reports to a custom range
      const cur = repRange() || {}; let from = el.dataset.rdate === 'from' ? el.value : cur.from || ''; let to = el.dataset.rdate === 'to' ? el.value : cur.to || '';
      if (from && to && from > to) [from, to] = [to, from];
      ui.rp = 'custom'; ui.rFrom = from; ui.rTo = to; render({ keepScroll: true }); return;
    }
    if (el.dataset.memdate) { if (el.value) { ui.memPid = el.dataset.memdate; ui.memDate = el.value; render({ keepScroll: true }); } return; }
    if (el.dataset.docpick !== undefined) return handleDocPick(el);
    if (el.dataset.bind && el.type !== 'search') { ui[el.dataset.bind] = el.value; if (el.dataset.bind === 'fundsSite') ui.fundsPay = null; render({ keepScroll: true }); return; }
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
      commit(`Workers added – ${proj(pid).name} (${ids.length})`); closeSheet(); render({ keepScroll: true });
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
      const err = required(f, ['mname', 'mrate']); if (err) return formError(f, err);
      const name = f.mname.value.trim().replace(/\s+/g, ' '); const rate = Math.round(+f.mrate.value * 100) / 100;
      if (!(rate > 0)) return formError(f, 'Enter the rate per unit.');
      if (SEED.materials.some((m) => m.name.toLowerCase() === name.toLowerCase() || m.short.toLowerCase() === name.toLowerCase())) return formError(f, 'This material already exists.');
      const m = { id: 'mx' + Date.now().toString(36), name, short: name, ml: name, group: f.mgroup.value, unit: f.munit.value, supplier: f.msup.value, rate, lots: [], custom: true };
      (overlay.mats ||= []).push(m); touched.push(m.id); commit(`New material – ${name} (${m.unit})`); closeSheet();
      const mf = document.querySelector('form[data-form="material"]');
      if (mf) {
        mf.mat.add(new Option(`${m.name} (${m.unit})`, m.id)); mf.mat.value = m.id; mf.mat.dispatchEvent(new Event('change', { bubbles: true }));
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
    const groups = DOC_KINDS.map(([k]) => [k, docs.filter((d) => d.kind === k)]).filter(([, l]) => l.length);
    return head + groups.map(([k, l]) => `<div class="card">${sectionHead(`${docKind(k)} <span class="muted small">${l.length}</span>`)}<div class="doc-grid">${l.map((d) => `<button class="doc-card" data-act="doc-open" data-id="${d.id}">
        <span class="doc-th">${d.thumb ? `<img src="${d.thumb}" alt="">` : `<span class="doc-pdf">${icon('file', 30)}<b>PDF</b></span>`}</span>
        <b>${esc(d.name)}</b><small>${dShort(d.date)} · ${DOCS.kb(d.size)}</small>${isPending(d.id) ? `<span class="tag pend">${icon('cloudOff', 12)}${t('Waiting to upload')}</span>` : `<span class="tag good">${icon('cloudCheck', 12)}${t('Uploaded')}</span>`}</button>`).join('')}</div></div>`).join('');
  }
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
  function closeViewer() { const v = document.getElementById('viewer'); if (v) v.remove(); if (viewerUrl) { URL.revokeObjectURL(viewerUrl); viewerUrl = null; } }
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
      toast(`Photo attached (${Math.round((data.length * 0.75) / 1024)} KB after compression)`);
    };
    img.src = url;
  }

  // ================= render =================
  let lastRoute = '';
  function render({ keepScroll = false } = {}) {
    const r = route();
    const locked = !sessionStorage.getItem('cf-unlocked');
    if (locked && !['splash', 'login'].includes(r.name)) { replaceTo('#/splash'); return; }
    const key = location.hash;
    if (keepScroll && key === lastRoute && (r.name === 'new' || r.name === 'edit') && app.querySelector('form[data-form]')) { refreshSyncChip(); return; }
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
    app.innerHTML = `<div class="screen ${r.name}${key !== lastRoute ? ' enter' : ''}">${statusBar()}<div class="scroll">${v.html}</div>${v.nav ? bottomNav(v.nav) : ''}</div>`;
    const sc2 = app.querySelector('.scroll');
    if (keepScroll && key === lastRoute) sc2.scrollTop = prevTop;
    lastRoute = key;
    if (r.name === 'new' || r.name === 'edit') { const f = app.querySelector('form[data-form]'); if (f && !restoreDraft(f, key) && FORM_UPDATE[f.dataset.form]) FORM_UPDATE[f.dataset.form](f); }
    if (r.name === 'attendance' || r.name === 'wages') wagesSummary();
    document.querySelectorAll('.side [data-go]').forEach((a) => a.classList.toggle('on', a.dataset.go === '#/' + r.parts.join('/')));
  }
  window.addEventListener('hashchange', () => {
    if (goingBack) depth = Math.max(0, depth - 1); else if (!replacing) depth++;
    goingBack = false; replacing = false; closeSheet(); closeViewer();
    if (!/^#\/site\/[^/]+\/labour/.test(location.hash)) ui.memDate = null; // the Members tab opens on today
    if (!/^#\/site\/[^/]+\/funds/.test(location.hash)) ui.fundsTab = null; // Funds opens on Client Income; loans show only when tapped
    render();
  });

  // ================= boot =================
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
      ${opts.length > 8 ? `<div class="pk-search">${icon('search', 16)}<input type="search" placeholder="Search" aria-label="Search the list"></div>` : ''}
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
