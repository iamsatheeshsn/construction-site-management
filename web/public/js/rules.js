/* ConstructFlow money rules. One copy, used by the app in the browser and by the server, so their figures always agree.
   See "Business rules and calculations" in the requirements. Amounts are in rupees and every total is exact to the paisa. */
(function (root) {
  'use strict';

  const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100 || 0;
  const sum = (arr, f) => r2(arr.reduce((s, x) => s + (f ? f(x) : x), 0));
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const inRange = (d, r) => !r || ((!r.from || d >= r.from) && (!r.to || d <= r.to));
  const rk = (r) => (r ? `${r.from || ''}~${r.to || ''}` : '');

  // ---------- rules for one entry ----------
  const materialAmount = (qty, rate) => Math.round((+qty || 0) * (+rate || 0));
  const dayWage = (daily, status) => (status === 'present' ? daily : status === 'half' ? r2(daily / 2) : 0);
  // categories left blank share whatever the filled-in ones have not used, in proportion to their standard shares
  function splitBudget(budget, entered, categories) {
    const out = {}; const blank = [];
    for (const c of categories) { const raw = entered[c.id]; const none = raw === '' || raw === undefined || raw === null; out[c.id] = none ? 0 : Math.round(+raw || 0); if (none && c.share) blank.push(c); }
    const rest = budget - sum(Object.values(out)); const shares = blank.reduce((s, c) => s + c.share, 0);
    if (rest > 0 && shares) { let left = rest; blank.forEach((c, i) => { const v = i === blank.length - 1 ? left : Math.round((rest * c.share) / shares / 1000) * 1000; out[c.id] = v; left -= v; }); }
    return out;
  }
  // Whose Fund: anything above what the person still has on the site is recorded as a loan from them
  const fundShortfall = (amount, balance) => Math.max(0, r2(amount - Math.max(0, balance)));
  // returns the number in the usual form, or null when it is not a valid Indian number
  // the phone number used to log in: an Indian mobile number as 10 digits, or null
  function loginPhone(v) {
    const d = String(v || '').replace(/\D/g, '').replace(/^(0091|91|0)(?=\d{10}$)/, '');
    return /^[6-9]\d{9}$/.test(d) ? d : null;
  }
  const EASY_PINS = ['1234', '4321', '0123', '3210', '1212', '2121', '1122', '2580', '0852', '6789', '9876', '2345', '5678', '1004', '2000'];
  // what is wrong with a new PIN, or '' when it is fine
  function pinProblem(pin, phone) {
    if (!/^\d{4}$/.test(String(pin))) return 'Enter 4 digits.';
    const own = String(phone || ''); // the start or end of the owner's own number is the first thing a stranger tries
    return /^(\d)\1{3}$/.test(pin) || EASY_PINS.includes(pin) || (own && (own.startsWith(pin) || own.endsWith(pin))) ? 'Choose a PIN that is harder to guess.' : '';
  }
  function normPhone(v) {
    const all = String(v).replace(/\D/g, ''); const d = all.replace(/^(91|0)(?=\d{10}$)/, '');
    if (/^[6-9]\d{9}$/.test(d)) return d.slice(0, 5) + ' ' + d.slice(5);
    if (/^0\d{9,10}$/.test(all)) return String(v).trim();
    return null;
  }
  const isGstin = (g) => /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g);

  // ---------- what a record may hold: checked on the phone before saving and again on the server ----------
  // tN text up to N letters · id another record · d date · e date of an entry (not in the future) · m amount · p amount above zero · n number · a|b one of these. "!" = required
  const MAX_FILE = 15 * 1024 * 1024; const FILE_PART = 1024 * 1024; // photos and documents are sent in parts of 1 MB
  const FIELDS = {
    categories: { en: 't60!', ml: 't120', color: 't9!', share: 'n', custom: 'b' },
    people: { name: 't120!', role: 't30!', phone: 't30', place: 't120', address: 't300', notes: 't500' },
    suppliers: { name: 't160!', contact: 't120', phone: 't30', address: 't300', gstin: 't15', deals: 't200' },
    materials: { name: 't80!', short: 't50!', ml: 't120', group: 't40!', unit: 't20!', rate: 'm', supplier: 'id', custom: 'b' },
    workers: { name: 't120!', trade: 't60!', wage: 'p!', phone: 't30', from: 't120', joined: 'd', pic: 'id' },
    projects: { name: 't160!', location: 't160!', area: 'n', desc: 't5000', client: 'id!', start: 'd!', expectedEnd: 'd', actualEnd: 'd', status: 'active|stopped|completed!', progress: 'n', budget: 'p!', budgets: 'budgets' },
    files: { kind: 'document|photo|bill|portrait!', pid: 'id', doc: 't40', name: 't200!', mime: 'image/jpeg|application/pdf!', size: 'n!', w: 'n', h: 'n', date: 'e!' },
    assignments: { wid: 'id!', pid: 'id!', from: 'd!', to: 'd' },
    materialReceipts: { pid: 'id!', sid: 'id', date: 'e!', invoice: 't60', vehicle: 't30', note: 't500', opening: 'b', amount: 'p!', bill: 'id', items: 'items!' },
    payments: { pid: 'id!', kind: 'expense|supplier|wages|salary|advance!', cat: 'id!', date: 'e!', amount: 'p!', mode: 't30!', ref: 't120', desc: 't300', notes: 't2000', sid: 'id', rid: 'id', wid: 'id', vehicle: 't80', paidTo: 't120', paidToInfo: 't300', paidBy: 'id', opening: 'b', bill: 'id', funding: 'funding' },
    receipts: { pid: 'id!', person: 'id!', date: 'e!', amount: 'p!', type: 'revenue|investment!', mode: 't30!', ref: 't120', note: 't500', opening: 'b', payId: 'id' },
    adjustments: { pid: 'id!', wid: 'id!', date: 'e!', amount: 'p!', desc: 't300', payId: 'id' },
    attendance: { pid: 'id!', wid: 'id!', date: 'e!', status: 'present|half|absent!', wage: 'm', amt: 'm', day: 'id' },
  };
  const isId = (v) => typeof v === 'string' && /^[\w-]{1,40}$/.test(v);
  const isDay = (v) => typeof v === 'string' && /^(19|20)\d\d-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
  const isMoney = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e10 && Math.abs(v * 100 - Math.round(v * 100)) < 1e-4;
  // returns { field, msg } for the first thing that is wrong, or null
  function checkRecord(table, rec, lastDay) {
    const spec = FIELDS[table]; if (!spec) return { field: '', msg: 'This entry is not complete.' };
    for (const [field, rule] of Object.entries(spec)) {
      const v = rec[field]; const must = rule.endsWith('!'); const type = must ? rule.slice(0, -1) : rule; const bad = (msg) => ({ field, msg });
      if (v === undefined || v === null || v === '') { if (must) return bad(type === 'p' ? 'Enter an amount above zero.' : 'Please fill this in.'); continue; }
      if (/^t\d+$/.test(type)) { if (typeof v !== 'string') return bad('This entry is not complete.'); if (v.length > +type.slice(1)) return bad('This text is too long.'); }
      else if (type === 'id') { if (!isId(v)) return bad('This entry is not complete.'); }
      else if (type === 'd' || type === 'e') { if (!isDay(v)) return bad('Please choose a date.'); if (type === 'e' && lastDay && v > lastDay) return bad('The date cannot be in the future.'); }
      else if (type === 'p') { if (!isMoney(v)) return bad('This amount is not right.'); if (!(v > 0)) return bad('Enter an amount above zero.'); }
      else if (type === 'm') { if (!isMoney(v)) return bad('This amount is not right.'); }
      else if (type === 'n') { if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1e8) return bad('This number is not right.'); }
      else if (type === 'b') { if (typeof v !== 'boolean') return bad('This entry is not complete.'); }
      else if (type === 'budgets') { if (typeof v !== 'object' || !Object.entries(v).every(([k, n]) => isId(k) && isMoney(n))) return bad('This amount is not right.'); }
      else if (type === 'items') { const it = Array.isArray(v) && v.length === 1 && v[0]; if (!it || !(rec.opening || isId(it.mat)) || !isMoney(it.qty || 0) && !(it.qty > 0 && it.qty < 1e10) || !isMoney(it.rate || 0)) return bad('This entry is not complete.'); }
      else if (type === 'funding') { if (!Array.isArray(v) || !v.every((x) => x && isId(x.person) && isMoney(x.amount))) return bad('Choose whose fund was used.'); }
      else if (!type.split('|').includes(v)) return bad('This entry is not complete.');
    }
    if (table === 'projects' && rec.progress > 100) return { field: 'progress', msg: 'Enter a number from 0 to 100.' };
    if (table === 'projects' && rec.expectedEnd && rec.expectedEnd < rec.start) return { field: 'expectedEnd', msg: 'This must be after the start date.' };
    if (table === 'files' && (!(rec.size >= 1) || rec.size > MAX_FILE)) return { field: 'size', msg: 'This file is too large.' };
    if (table === 'files' && (rec.kind === 'document' || rec.kind === 'photo') && !rec.pid) return { field: 'pid', msg: 'This entry is not complete.' };
    if (table === 'payments') {
      const own = ['supplier', 'salary', 'advance'].includes(rec.kind) && !rec.opening; const rows = rec.funding || [];
      if (rows.length ? sum(rows, (x) => x.amount) !== r2(rec.amount) : own) return { field: 'funding', msg: 'Choose whose fund was used.' };
      if (['salary', 'advance'].includes(rec.kind) && !rec.wid) return { field: 'wid', msg: 'Please choose one.' };
    }
    return null;
  }

  // ---------- figures worked out from all the records ----------
  // source() gives { db, categories, today }. memo(key, fn) is optional: it keeps results until the records change.
  function create(source, memo) {
    const M = memo || ((key, fn) => fn());
    const T = (tb) => source().db[tb];
    const proj = (id) => T('projects').find((p) => p.id === id);

    const activeProjects = () => T('projects').filter((p) => p.status === 'active');
    const openProjects = () => T('projects').filter((p) => p.status !== 'completed'); // on going and stopped: money is still owed on both
    const siteProgress = (p) => (p.status === 'completed' ? 100 : Math.max(0, Math.min(100, Math.round(+p.progress || 0))));
    const byP = (tb, pid) => M(`${tb}:${pid}`, () => (pid ? T(tb).filter((r) => r.pid === pid) : T(tb)));

    function costs(pid, range) {
      return M(`costs:${pid}:${rk(range)}`, () => {
        const c = Object.fromEntries(source().categories.map((ct) => [ct.id, 0]));
        const add = (id, n) => { c[id] = r2((c[id] || 0) + n); };
        for (const m of byP('materialReceipts', pid)) if (inRange(m.date, range)) add('materials', m.amount);
        for (const a of byP('attendance', pid)) if (inRange(a.date, range)) add('labour', a.wage);
        for (const p of byP('payments', pid)) if ((p.kind === 'expense' || p.kind === 'wages') && inRange(p.date, range)) add(p.cat, p.amount);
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
        return { revenue, investment, total: r2(revenue + investment) };
      });
    }
    function supplierStats(sid, pid) {
      return M(`sup:${sid}:${pid}`, () => {
        const purchases = sum(byP('materialReceipts', pid).filter((m) => m.sid === sid), (m) => m.amount);
        const paid = sum(byP('payments', pid).filter((p) => p.kind === 'supplier' && p.sid === sid), (p) => p.amount);
        return { purchases, paid, due: r2(purchases - paid) };
      });
    }
    // what is still owed on each receipt: a payment made with the entry settles that receipt, other supplier payments settle the oldest first
    const receiptDues = (sid, pid) => M(`rd:${sid}:${pid}`, () => {
      const recs = byP('materialReceipts', pid).filter((r) => r.sid === sid); const due = Object.fromEntries(recs.map((r) => [r.id, r.amount])); let pool = 0;
      for (const p of byP('payments', pid)) if (p.kind === 'supplier' && p.sid === sid) { const own = p.rid && due[p.rid] !== undefined ? Math.min(due[p.rid], p.amount) : 0; if (own) due[p.rid] = r2(due[p.rid] - own); pool = r2(pool + p.amount - own); }
      for (const r of recs) { const x = Math.min(due[r.id], pool); due[r.id] = r2(due[r.id] - x); pool = r2(pool - x); }
      return due;
    });
    const receiptDue = (r) => receiptDues(r.sid, r.pid)[r.id] || 0;
    function workerLedger(wid, pid) {
      return M(`wl:${wid}:${pid}`, () => {
        const att = byP('attendance', pid).filter((a) => a.wid === wid);
        const pays = byP('payments', pid).filter((p) => p.wid === wid);
        const adj = byP('adjustments', pid).filter((a) => a.wid === wid);
        const days = sum(att, (a) => (a.status === 'present' ? 1 : a.status === 'half' ? 0.5 : 0));
        const own = sum(att, (a) => a.amt || 0); // this worker's part of a daily total, when it was entered: earned and paid together
        const earned = sum([sum(att, (a) => a.wage), own]);
        const salary = sum([sum(pays.filter((p) => p.kind === 'salary'), (p) => p.amount), own]);
        const advances = sum(pays.filter((p) => p.kind === 'advance'), (p) => p.amount);
        const recovered = sum(adj, (a) => a.amount);
        return { days, earned, salary, advances, recovered, advBal: r2(advances - recovered), due: r2(earned - salary - recovered) };
      });
    }
    function personFunds(pr, pid, exceptPayment) {
      return M(`pf:${pr}:${pid}:${exceptPayment || ''}`, () => {
        const received = sum(byP('receipts', pid).filter((r) => r.person === pr && !(exceptPayment && r.payId === exceptPayment)), (r) => r.amount);
        const used = sum(byP('payments', pid).filter((p) => p.id !== exceptPayment).flatMap((p) => (p.funding || []).filter((f) => f.person === pr)), (f) => f.amount);
        return { received, used, balance: r2(received - used) };
      });
    }
    const projectPeople = (pid) => M(`pp:${pid}`, () => {
      const ids = new Set(byP('receipts', pid).map((r) => r.person));
      return T('people').filter((p) => ids.has(p.id));
    });
    function wageTotals(pid) {
      return M(`wt:${pid}`, () => {
        const wids = [...new Set(byP('attendance', pid).map((a) => a.wid).concat(byP('payments', pid).filter((p) => p.wid).map((p) => p.wid)))];
        const all = wids.map((w) => workerLedger(w, pid));
        return { due: sum(all, (l) => l.due), advBal: sum(all, (l) => l.advBal), earned: sum(all, (l) => l.earned), paid: sum(all, (l) => l.salary + l.advances) };
      });
    }
    const supplierDueForProject = (pid) => sum(T('suppliers'), (s) => Math.max(0, supplierStats(s.id, pid).due));
    function projectStats(pid) {
      return M(`ps:${pid}`, () => {
        const p = proj(pid); const c = costs(pid); const f = fundsIn(pid); const paid = cashOut(pid);
        const w = wageTotals(pid); const supDue = sum(T('suppliers'), (s) => supplierStats(s.id, pid).due);
        return {
          p, cost: c.total, costs: c, paid, revenue: f.revenue, investment: f.investment, received: f.total,
          available: r2(f.total - paid), supDue, wageDue: w.due, advBal: w.advBal,
          used: pct(c.total, p.budget), remaining: r2(p.budget - c.total), over: c.total > p.budget,
        };
      });
    }
    function pnl(pid) {
      const s = projectStats(pid);
      const finalCost = r2(s.paid + s.supDue + s.wageDue - s.advBal); // equals accrued cost
      return {
        p: s.p, revenue: s.revenue, investment: s.investment, cashPaid: s.paid, supDue: s.supDue, wageDue: s.wageDue, advBal: s.advBal,
        finalCost, costs: s.costs, profit: r2(s.revenue - finalCost), // loans are not income
      };
    }
    const portfolio = () => M('portfolio', () => {
      const act = openProjects();
      return { budget: sum(act, (p) => p.budget), cost: sum(act, (p) => projectStats(p.id).cost), available: sum(act, (p) => projectStats(p.id).available), count: act.length };
    });

    const currentSite = (wid) => {
      const day = source().today; const a = T('assignments').filter((x) => x.wid === wid && x.from <= day && (!x.to || x.to >= day));
      return a.length ? a[a.length - 1].pid : null;
    };
    const crewOn = (pid, date) => T('workers').filter((w) => T('assignments').some((a) => a.wid === w.id && a.pid === pid && a.from <= date && (!a.to || a.to >= date)));
    const attOn = (wid, pid, date) => byP('attendance', pid).find((a) => a.wid === wid && a.date === date);

    // Daily wages: one payment per site and working date, for all the workers who worked that day.
    // Attendance rows with `day` belong to that payment. Rows with a wage and no `day` are older entries, recorded and paid worker by worker.
    const dayEntry = (pid, date) => byP('payments', pid).find((p) => p.kind === 'wages' && p.date === date);
    const dayCrew = (pay) => byP('attendance', pay.pid).filter((a) => a.day === pay.id);
    const oldWage = (a) => !!a && !a.day && a.wage > 0;
    // who can be picked for a date: assigned to the site on that date or now, or already recorded there
    function wageCrew(pid, date) {
      const p = proj(pid); const ids = new Set(crewOn(pid, date).concat(p.status === 'completed' ? [] : crewOn(pid, source().today)).map((w) => w.id));
      for (const a of byP('attendance', pid)) if (a.date === date && (a.day || a.wage > 0)) ids.add(a.wid);
      return T('workers').filter((w) => ids.has(w.id));
    }
    const wageDays = (pid) => M(`wd:${pid}`, () => {
      const by = {}; const at = (d) => (by[d] ||= { date: d, n: 0, amount: 0, ids: [] });
      for (const a of byP('attendance', pid)) if (a.day || a.wage > 0) { const x = at(a.date); x.n++; x.amount = r2(x.amount + a.wage); }
      for (const p of byP('payments', pid)) if (p.kind === 'wages') { const x = at(p.date); x.amount = r2(x.amount + p.amount); x.ids.push(p.id); if (p.attachment) x.shot = true; }
      return Object.values(by).sort((a, b) => (a.date < b.date ? 1 : -1));
    });

    return {
      activeProjects, openProjects, siteProgress, byP, costs, cashOut, fundsIn, supplierStats, receiptDues, receiptDue, workerLedger, personFunds, projectPeople,
      wageTotals, supplierDueForProject, projectStats, pnl, portfolio, currentSite, crewOn, attOn, dayEntry, dayCrew, oldWage, wageCrew, wageDays,
    };
  }

  const api = { create, FIELDS, MAX_FILE, FILE_PART, checkRecord, r2, sum, pct, inRange, rk, materialAmount, dayWage, splitBudget, fundShortfall, normPhone, loginPhone, pinProblem, isGstin };
  root.CF_RULES = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
