/* ConstructFlow prototype — sample data.
 * Every figure the app shows is derived from the transaction records built here
 * (material receipts, attendance, payments, fund receipts), so totals always reconcile.
 * Rates and wages reflect Kollam district, Kerala, 2025–26.
 * Generation is deterministic (seeded), so every load shows the same data. */
(function (root) {
  'use strict';

  const DATA_DATE = '2026-12-10';

  // ---------- seeded random ----------
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const R = mulberry32(20261210);
  const pick = (arr) => arr[Math.floor(R() * arr.length)];
  const between = (a, b) => a + Math.floor(R() * (b - a + 1));
  const roundTo = (n, step) => Math.round(n / step) * step;

  // ---------- dates (UTC, ISO yyyy-mm-dd) ----------
  const DAY = 86400000;
  const D = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const S = (t) => new Date(t).toISOString().slice(0, 10);
  const addDays = (s, n) => S(D(s) + n * DAY);
  const dow = (s) => new Date(D(s)).getUTCDay();
  const diffDays = (a, b) => Math.round((D(b) - D(a)) / DAY);
  const minDate = (a, b) => (a < b ? a : b);
  const maxDate = (a, b) => (a > b ? a : b);

  // Kerala public holidays / festival days when sites stay closed
  const HOLIDAYS = new Set([
    '2025-08-15', '2025-09-04', '2025-09-05', '2025-10-02', '2025-12-25',
    '2026-01-01', '2026-01-26', '2026-04-03', '2026-04-15', '2026-05-01',
    '2026-08-15', '2026-08-25', '2026-08-26', '2026-08-27', '2026-10-02',
  ]);
  const isWorkDay = (s) => dow(s) !== 0 && !HOLIDAYS.has(s);

  // ---------- master data ----------
  const people = [
    { id: 'p1', name: 'Shijesh', role: 'Owner', phone: '94470 21583', place: 'Kollam' },
    { id: 'p2', name: 'Ramesh Kumar', role: 'Partner', phone: '98950 47712', place: 'Kottiyam' },
    { id: 'p3', name: 'Suresh Nair', role: 'Partner', phone: '94963 18820', place: 'Chathannoor' },
    { id: 'p4', name: 'Thomas Varghese', role: 'Partner', phone: '97452 60391', place: 'Kundara' },
    { id: 'c1', name: 'Dr. Anitha Menon', role: 'Client', phone: '94461 77205', place: 'Kottiyam' },
    { id: 'c2', name: 'Joseph Mathew', role: 'Client', phone: '98472 33016', place: 'Thevally' },
    { id: 'c3', name: 'Sreenivasan Pillai', role: 'Client', phone: '94953 81447', place: 'Karunagappally' },
    { id: 'c4', name: 'Abdul Rasheed', role: 'Client', phone: '97448 02961', place: 'Kottarakkara' },
  ];

  const categories = [
    { id: 'materials', en: 'Materials', ml: 'സാമഗ്രികൾ', share: 0.52, color: '#2F6BFF' },
    { id: 'labour', en: 'Labour', ml: 'കൂലി', share: 0.34, color: '#F59E0B' },
    { id: 'transport', en: 'Equipment & Transportation', ml: 'ഉപകരണങ്ങളും ഗതാഗതവും', share: 0.08, color: '#8B5CF6' },
    { id: 'misc', en: 'Miscellaneous', ml: 'മറ്റുള്ളവ', share: 0.06, color: '#EC4899' },
  ];

  const suppliers = [
    { id: 's1', name: 'Sree Durga Hardwares & Cements', contact: 'Unnikrishnan', phone: '94472 11846', address: 'Main Road, Kottiyam, Kollam', gstin: '32AKXPU4471K1Z6', code: 'SDH', deals: 'Cement' },
    { id: 's2', name: 'Kundara M-Sand & Aggregates', contact: 'Shaji Mathew', phone: '98461 52230', address: 'Mukkada, Kundara, Kollam', gstin: '32ABFFK2290M1ZQ', code: 'KMS', deals: 'M-Sand, P-Sand' },
    { id: 's3', name: "St. Antony's Steel & Hardware", contact: 'Antony Joseph', phone: '94470 63318', address: 'Chinnakada, Kollam', gstin: '32AAQFS8812D1Z3', code: 'SAS', deals: 'TMT steel' },
    { id: 's4', name: 'Malanad Bricks & Blocks', contact: 'Gopakumar', phone: '97470 29154', address: 'Pulamon, Kottarakkara', gstin: '32BGLPG6630R1ZT', code: 'MBB', deals: 'Bricks, solid blocks' },
    { id: 's5', name: 'Ashtamudi Crushers', contact: 'Noushad', phone: '98953 40778', address: 'Perinad, Kollam', gstin: '32AAHFA5107N1Z9', code: 'ACR', deals: 'Metal (aggregate)' },
    { id: 's6', name: 'Varghese Tiles & Sanitary', contact: 'Biju Varghese', phone: '94950 71623', address: 'Kadappakada, Kollam', gstin: '32AFRPV9024C1ZK', code: 'VTS', deals: 'Tiles, sanitary' },
    { id: 's7', name: 'Punalur Timber Depot', contact: 'Rajeev', phone: '94473 85902', address: 'TB Junction, Punalur', gstin: '32AJYPR3318H1Z2', code: 'PTD', deals: 'Wood (Anjili, Teak)' },
  ];

  // group drives the filter chips on the Materials screen
  const materials = [
    { id: 'cement', name: 'Cement (OPC 53)', short: 'Cement', ml: 'സിമന്റ്', group: 'Cement', unit: 'Bags', supplier: 's1', lots: [50, 75, 100, 125, 150] },
    { id: 'msand', name: 'M-Sand', short: 'M-Sand', ml: 'എം-സാൻഡ്', group: 'Sand', unit: 'cft', supplier: 's2', lots: [100, 150, 200] },
    { id: 'psand', name: 'P-Sand (plastering)', short: 'P-Sand', ml: 'പി-സാൻഡ്', group: 'Sand', unit: 'cft', supplier: 's2', lots: [100, 150] },
    { id: 'm20', name: 'Metal 20 mm', short: 'Metal 20mm', ml: 'മെറ്റൽ 20mm', group: 'Metal', unit: 'cft', supplier: 's5', lots: [100, 150, 200] },
    { id: 'm40', name: 'Metal 40 mm', short: 'Metal 40mm', ml: 'മെറ്റൽ 40mm', group: 'Metal', unit: 'cft', supplier: 's5', lots: [100, 150] },
    { id: 'steel', name: 'TMT Steel Fe500D', short: 'Steel', ml: 'കമ്പി', group: 'Steel', unit: 'kg', supplier: 's3', lots: [500, 750, 1000, 1250, 1500, 2000] },
    { id: 'bricks', name: 'Wire-cut Bricks', short: 'Bricks', ml: 'ഇഷ്ടിക', group: 'Bricks', unit: 'Nos', supplier: 's4', lots: [2000, 2500, 3000, 4000, 5000] },
    { id: 'blocks', name: 'Solid Blocks 8"', short: 'Solid Blocks', ml: 'സോളിഡ് ബ്ലോക്ക്', group: 'Bricks', unit: 'Nos', supplier: 's4', lots: [300, 400, 500, 600] },
    { id: 'tiles', name: 'Vitrified Tiles 2×2', short: 'Tiles', ml: 'ടൈൽസ്', group: 'Tiles', unit: 'sqft', supplier: 's6', lots: [300, 450, 600, 750] },
    { id: 'wood', name: 'Anjili Wood', short: 'Wood', ml: 'തടി', group: 'Wood', unit: 'cft', supplier: 's7', lots: [12, 18, 24, 30] },
  ];

  // price history (step function by date); rupees per unit
  const RATE_HISTORY = {
    cement: [['2025-01-01', 395], ['2025-11-01', 400], ['2026-02-01', 405], ['2026-06-01', 410], ['2026-10-01', 420]],
    msand: [['2025-01-01', 54], ['2026-01-01', 56], ['2026-07-01', 58]],
    psand: [['2025-01-01', 68], ['2026-01-01', 70], ['2026-07-01', 72]],
    m20: [['2025-01-01', 45], ['2026-04-01', 47], ['2026-09-01', 48]],
    m40: [['2025-01-01', 40], ['2026-04-01', 42]],
    steel: [['2025-01-01', 66], ['2025-10-01', 67.5], ['2026-03-01', 68], ['2026-08-01', 70], ['2026-11-01', 69]],
    bricks: [['2025-01-01', 9], ['2026-01-01', 9.5]],
    blocks: [['2025-01-01', 40], ['2026-01-01', 42]],
    tiles: [['2025-01-01', 55], ['2026-01-01', 58]],
    wood: [['2025-01-01', 2550], ['2026-01-01', 2650]],
  };
  function rateOn(mat, date) {
    let r = RATE_HISTORY[mat][0][1];
    for (const [d, v] of RATE_HISTORY[mat]) if (d <= date) r = v;
    return r;
  }

  const projects = [
    {
      id: 'P1', name: 'Green Valley Homes', location: 'Kottiyam, Kollam', type: 'G+1 Residence', area: 1650,
      client: 'c1', start: '2026-06-01', expectedEnd: '2027-01-30', actualEnd: null, status: 'active',
      budget: 2850000, contract: 3250000, progress: 78, costFactor: 0.97, hue: 0,
      partners: { initial: [['p1', 300000], ['p3', 250000], ['p4', 250000]], topup: ['p4', 'p3', 'p1'] },
      stageNote: 'Plastering done; flooring in progress',
    },
    {
      id: 'P2', name: 'Lakeview Residency', location: 'Thevally, Kollam', type: 'G+1 Residence (4 BHK)', area: 2400,
      client: 'c2', start: '2026-03-16', expectedEnd: '2027-03-31', actualEnd: null, status: 'active',
      budget: 4200000, contract: 4800000, progress: 62, costFactor: 1.06, hue: 1,
      partners: { initial: [['p1', 400000], ['p2', 300000], ['p3', 300000], ['p4', 200000]], topup: ['p3', 'p2', 'p4', 'p1'] },
      stageNote: 'First floor roof slab done; brickwork in progress',
    },
    {
      id: 'P3', name: 'Sree Nilayam Villa', location: 'Karunagappally, Kollam', type: 'Single-storey Villa (3 BHK)', area: 1200,
      client: 'c3', start: '2026-09-07', expectedEnd: '2027-04-30', actualEnd: null, status: 'active',
      budget: 1950000, contract: 2240000, progress: 30, costFactor: 0.98, hue: 2,
      partners: { initial: [['p1', 200000], ['p2', 150000]], topup: ['p2', 'p1'] },
      stageNote: 'Basement done; walls up to lintel',
    },
    {
      id: 'P4', name: 'Hilltop Residence', location: 'Kottarakkara, Kollam', type: 'G+1 Residence', area: 1900,
      client: 'c4', start: '2025-06-02', expectedEnd: '2026-03-31', actualEnd: '2026-03-27', status: 'completed',
      budget: 3300000, contract: 3780000, progress: 100, costFactor: 1.04, hue: 3,
      partners: { initial: [['p1', 300000], ['p2', 200000], ['p4', 200000]], topup: ['p2', 'p4', 'p1'] },
      stageNote: 'Handed over to client on 02 Apr 2026',
    },
  ];

  const workers = [
    { id: 'w1', name: 'Ravi Kumar', trade: 'Head Mason', wage: 1250, phone: '94478 30215', joined: '2025-05-20', from: 'Kottiyam' },
    { id: 'w2', name: 'Suresh Babu', trade: 'Mason', wage: 1100, phone: '98466 12907', joined: '2025-05-20', from: 'Mylapore' },
    { id: 'w3', name: 'Manikandan', trade: 'Mason', wage: 1100, phone: '97455 61382', joined: '2026-03-10', from: 'Kundara' },
    { id: 'w4', name: 'Ganesh', trade: 'Helper', wage: 900, phone: '94962 70458', joined: '2025-05-20', from: 'Kottiyam' },
    { id: 'w5', name: 'Biju Thomas', trade: 'Carpenter', wage: 1150, phone: '98950 66213', joined: '2026-05-28', from: 'Kundara' },
    { id: 'w6', name: 'Rajan P.', trade: 'Bar Bender', wage: 1050, phone: '94475 08831', joined: '2025-05-20', from: 'Ezhukone' },
    { id: 'w7', name: 'Shibu', trade: 'Helper', wage: 900, phone: '97470 15569', joined: '2025-05-20', from: 'Kottiyam' },
    { id: 'w8', name: 'Anil Kumar', trade: 'Mason', wage: 1100, phone: '94460 92174', joined: '2026-03-10', from: 'Thevally' },
    { id: 'w9', name: 'Rahul Das', trade: 'Helper', wage: 850, phone: '70290 41836', joined: '2026-03-10', from: 'Murshidabad, WB' },
    { id: 'w10', name: 'Sujith', trade: 'Helper', wage: 900, phone: '98472 55310', joined: '2026-10-28', from: 'Karunagappally' },
    { id: 'w11', name: 'Mohammed Ali', trade: 'Mason', wage: 1100, phone: '94959 33027', joined: '2026-03-10', from: 'Kilikolloor' },
    { id: 'w12', name: 'Bablu Sheikh', trade: 'Helper', wage: 850, phone: '62970 18845', joined: '2026-03-10', from: 'Malda, WB' },
    { id: 'w13', name: 'Prasad', trade: 'Painter', wage: 1000, phone: '94471 64490', joined: '2026-01-05', from: 'Chathannoor' },
    { id: 'w14', name: 'Vinod', trade: 'Helper', wage: 900, phone: '97456 20817', joined: '2026-09-01', from: 'Oachira' },
    { id: 'w15', name: 'Santhosh', trade: 'Mason', wage: 1100, phone: '94467 81253', joined: '2026-09-01', from: 'Karunagappally' },
    { id: 'w16', name: 'Jibin Joseph', trade: 'Carpenter', wage: 1150, phone: '98953 07746', joined: '2026-07-27', from: 'Kundara' },
    { id: 'w17', name: 'Rafiq', trade: 'Helper', wage: 850, phone: '70340 59162', joined: '2026-09-01', from: 'Karunagappally' },
    { id: 'w18', name: 'Sunil', trade: 'Tiles Worker', wage: 1150, phone: '94954 26638', joined: '2026-02-02', from: 'Kollam' },
  ];

  // crew assignments: worker, project, from, to, attendance probability
  const assignments = [
    ['w1', 'P4', '2025-06-02', '2026-03-27', 0.9], ['w2', 'P4', '2025-06-02', '2026-03-27', 0.86],
    ['w4', 'P4', '2025-06-02', '2026-03-27', 0.85], ['w6', 'P4', '2025-06-02', '2025-12-20', 0.55],
    ['w7', 'P4', '2025-06-02', '2026-03-27', 0.84], ['w13', 'P4', '2026-01-05', '2026-03-27', 0.85],
    ['w18', 'P4', '2026-02-02', '2026-03-27', 0.8],
    ['w3', 'P2', '2026-03-16', DATA_DATE, 0.86], ['w8', 'P2', '2026-03-16', DATA_DATE, 0.84],
    ['w9', 'P2', '2026-03-16', DATA_DATE, 0.82], ['w11', 'P2', '2026-03-16', DATA_DATE, 0.82],
    ['w12', 'P2', '2026-03-16', '2026-09-30', 0.8], ['w6', 'P2', '2026-04-06', '2026-07-31', 0.35],
    ['w16', 'P2', '2026-08-03', DATA_DATE, 0.45], ['w13', 'P2', '2026-11-02', DATA_DATE, 0.75],
    ['w1', 'P1', '2026-06-01', DATA_DATE, 0.9], ['w2', 'P1', '2026-06-01', DATA_DATE, 0.86],
    ['w4', 'P1', '2026-06-01', DATA_DATE, 0.85], ['w7', 'P1', '2026-06-01', DATA_DATE, 0.84],
    ['w5', 'P1', '2026-06-01', DATA_DATE, 0.6], ['w18', 'P1', '2026-11-16', DATA_DATE, 0.85],
    ['w15', 'P3', '2026-09-07', DATA_DATE, 0.85], ['w14', 'P3', '2026-09-07', DATA_DATE, 0.82],
    ['w17', 'P3', '2026-09-07', DATA_DATE, 0.75], ['w10', 'P3', '2026-11-02', DATA_DATE, 0.6],
    ['w12', 'P3', '2026-10-01', DATA_DATE, 0.55],
  ];

  // salary advances: worker, project, date, amount, note
  const advanceEvents = [
    ['w1', 'P4', '2025-08-30', 2500, 'Onam advance'], ['w2', 'P4', '2025-08-30', 2500, 'Onam advance'],
    ['w4', 'P4', '2025-08-30', 2500, 'Onam advance'], ['w7', 'P4', '2025-08-30', 2500, 'Onam advance'],
    ['w6', 'P4', '2025-08-30', 2500, 'Onam advance'],
    ['w1', 'P1', '2026-08-22', 3000, 'Onam advance'], ['w2', 'P1', '2026-08-22', 3000, 'Onam advance'],
    ['w4', 'P1', '2026-08-22', 3000, 'Onam advance'], ['w7', 'P1', '2026-08-22', 3000, 'Onam advance'],
    ['w3', 'P2', '2026-08-22', 3000, 'Onam advance'], ['w8', 'P2', '2026-08-22', 3000, 'Onam advance'],
    ['w9', 'P2', '2026-08-22', 3000, 'Onam advance'], ['w11', 'P2', '2026-08-22', 3000, 'Onam advance'],
    ['w12', 'P2', '2026-08-22', 3000, 'Onam advance'],
    ['w15', 'P3', '2026-10-24', 5000, 'Medical expense'],
    ['w9', 'P2', '2026-10-17', 6000, 'Travel home – Murshidabad'],
    ['w11', 'P2', '2026-11-21', 8000, "Daughter's school fees"],
    ['w4', 'P1', '2026-11-28', 3000, 'Personal'],
    ['w12', 'P3', '2026-12-05', 4000, 'Sending money home'],
  ];

  // ---------- record stores ----------
  const materialReceipts = [];   // {id, pid, sid, date, invoice, vehicle, items:[{mat, qty, unit, rate, amount}], amount}
  const attendance = [];         // {id, pid, wid, date, status, wage}
  const payments = [];           // {id, pid, date, amount, kind, cat, sid?, wid?, desc, mode, paidBy, funding:[{person, amount}]}
  const adjustments = [];        // {id, pid, wid, date, amount, kind:'recovery'}
  const receipts = [];           // {id, pid, person, date, amount, type:'investment'|'revenue', mode, ref, note}

  let seq = 1000;
  const nid = (p) => p + (++seq);
  const proj = (id) => projects.find((p) => p.id === id);
  const projEnd = (p) => (p.status === 'completed' ? p.actualEnd : DATA_DATE);
  function progressAt(p, date) {
    if (date < p.start) return 0;
    const end = projEnd(p);
    const span = Math.max(1, diffDays(p.start, end));
    const f = Math.min(1, diffDays(p.start, date) / span);
    return f * (p.status === 'completed' ? 1 : p.progress / 100);
  }
  const finalCost = (p) => p.budget * p.costFactor;

  const PLATE_LETTERS = ['AB', 'AK', 'AM', 'AQ', 'AT', 'AX', 'BC', 'BF', 'BH', 'BL', 'BN', 'BR'];
  const PLATE_RTO = { s1: 'KL-02', s2: 'KL-61', s3: 'KL-02', s4: 'KL-24', s5: 'KL-02', s6: 'KL-02', s7: 'KL-25' };
  const fleet = {};
  function vehicleFor(sid) {
    if (!fleet[sid]) fleet[sid] = [0, 1, 2].map(() => `${PLATE_RTO[sid]} ${pick(PLATE_LETTERS)} ${between(1000, 9899)}`);
    return pick(fleet[sid]);
  }
  const invoiceSeq = { s1: 2140, s2: 860, s3: 3310, s4: 512, s5: 1475, s6: 388, s7: 96 };
  const supplierOf = (sid) => suppliers.find((s) => s.id === sid);

  // ---------- materials ----------
  const MAT_PHASES = [
    [0.12, { m40: 3, m20: 2, msand: 3, cement: 3, steel: 2 }],
    [0.40, { cement: 4, steel: 4, m20: 3, msand: 3, blocks: 2 }],
    [0.65, { bricks: 4, cement: 4, msand: 3, steel: 2, wood: 1, m20: 1 }],
    [0.85, { psand: 4, cement: 4, msand: 2, wood: 1 }],
    [1.01, { tiles: 4, cement: 2, psand: 2, wood: 1 }],
  ];
  function weightedPick(weights) {
    const entries = Object.entries(weights);
    const total = entries.reduce((s, [, w]) => s + w, 0);
    let r = R() * total;
    for (const [k, w] of entries) { if ((r -= w) <= 0) return k; }
    return entries[0][0];
  }
  function genMaterials(p) {
    const target = finalCost(p) * 0.52;
    const end = projEnd(p);
    let cum = 0;
    let date = p.start;
    while (date <= end) {
      if (isWorkDay(date)) {
        const phase = progressAt(p, date) / (p.status === 'completed' ? 1 : 1);
        const wantToDate = target * Math.min(1, progressAt(p, addDays(date, 6)));
        let n = 0;
        while (cum < wantToDate && n < 2) {
          const weights = MAT_PHASES.find(([lim]) => phase < lim)[1];
          const mid = weightedPick(weights);
          const m = materials.find((x) => x.id === mid);
          const qty = pick(m.lots);
          const rate = rateOn(mid, date);
          const amount = Math.round(qty * rate);
          const sid = m.supplier;
          invoiceSeq[sid] += between(3, 18);
          const fy = date >= date.slice(0, 4) + '-04-01' ? date.slice(2, 4) + '-' + String(+date.slice(2, 4) + 1).padStart(2, '0')
            : String(+date.slice(2, 4) - 1).padStart(2, '0') + '-' + date.slice(2, 4);
          materialReceipts.push({
            id: nid('MR'), pid: p.id, sid, date,
            invoice: `${supplierOf(sid).code}/${fy}/${invoiceSeq[sid]}`,
            vehicle: vehicleFor(sid),
            items: [{ mat: mid, qty, unit: m.unit, rate, amount }],
            amount, note: '',
          });
          cum += amount; n++;
        }
      }
      date = addDays(date, between(2, 4));
    }
  }

  // ---------- labour ----------
  function genAttendance() {
    for (const [wid, pid, from, to] of assignments) {
      const p = proj(pid);
      const w = workers.find((x) => x.id === wid);
      const prob = assignments.find((a) => a[0] === wid && a[1] === pid && a[2] === from)[4];
      const end = minDate(to, projEnd(p));
      for (let d = maxDate(from, p.start); d <= end; d = addDays(d, 1)) {
        if (!isWorkDay(d)) continue;
        const r = R();
        const status = r < prob ? 'present' : r < prob + 0.05 ? 'half' : 'absent';
        const wage = status === 'present' ? w.wage : status === 'half' ? w.wage / 2 : 0;
        attendance.push({ id: nid('AT'), pid, wid, date: d, status, wage });
      }
    }
  }

  function genWages() {
    // weekly settlement every Saturday; advances recovered in instalments
    const byWorker = {};
    for (const a of attendance) (byWorker[a.wid + '|' + a.pid] ||= []).push(a);
    for (const key of Object.keys(byWorker)) {
      const [wid, pid] = key.split('|');
      const rows = byWorker[key];
      const first = rows[0].date;
      const last = rows[rows.length - 1].date;
      const advs = advanceEvents.filter((e) => e[0] === wid && e[1] === pid);
      for (const [, , date, amount, note] of advs) {
        payments.push({ id: nid('PY'), pid, date, amount, kind: 'advance', cat: 'labour', wid, desc: note, mode: amount >= 5000 ? 'UPI' : 'Cash', paidBy: 'p1' });
      }
      let advBal = 0;
      let sat = addDays(first, (6 - dow(first) + 7) % 7);
      const stop = addDays(last, 6);
      while (sat <= stop && sat <= DATA_DATE) {
        const weekStart = addDays(sat, -5);
        const earned = rows.filter((r) => r.date >= weekStart && r.date <= sat).reduce((s, r) => s + r.wage, 0);
        // advances given before this payday become recoverable
        advBal = advs.filter((e) => e[2] < sat).reduce((s, e) => s + e[3], 0)
          - adjustments.filter((x) => x.wid === wid && x.pid === pid).reduce((s, x) => s + x.amount, 0);
        let rec = 0;
        if (advBal > 0 && earned > 0) rec = Math.min(advBal, advBal > 3000 ? 1000 : 500, earned);
        if (rec > 0) adjustments.push({ id: nid('AD'), pid, wid, date: sat, amount: rec, kind: 'recovery', desc: 'Advance recovered from weekly wages' });
        const pay = earned - rec;
        if (pay > 0) {
          payments.push({ id: nid('PY'), pid, date: sat, amount: pay, kind: 'salary', cat: 'labour', wid, desc: `Weekly wages ${fmtShort(weekStart)} – ${fmtShort(sat)}`, mode: 'Cash', paidBy: 'p1' });
        }
        sat = addDays(sat, 7);
      }
    }
  }
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmtShort(s) { return `${+s.slice(8, 10)} ${MONTHS[+s.slice(5, 7) - 1]}`; }

  // ---------- direct expenses ----------
  const EXP = {
    transport: [
      ['Tipper hire – debris removal', 1800, 3500, 0, 1], ['Pickup van – shuttering material shifting', 1200, 2500, 0.1, 0.7],
      ['Lorry hire – steel unloading & local transport', 2500, 4500, 0.05, 0.6], ['Autorickshaw – small material transport', 300, 650, 0, 1],
      ['Mini lorry – tiles & sanitary shifting', 1500, 2800, 0.8, 1],
    ],
    equipment: [
      ['Concrete mixer & needle vibrator hire – slab concreting', 4500, 8500, 0.12, 0.7],
      ['Centering & shuttering rental (monthly)', 18000, 32000, 0.12, 0.62],
      ['Scaffolding rental', 6000, 12000, 0.45, 0.9], ['Tile cutter & grinder hire', 1200, 2200, 0.82, 1],
      ['Water pump hire – curing', 800, 1500, 0.1, 0.8], ['Drilling machine & breaker hire', 900, 1800, 0.5, 1],
    ],
    misc: [
      ['Tea & snacks for workers', 900, 1400, 0, 1], ['KSEB electricity bill (site)', 1200, 2800, 0.05, 1],
      ['Water tanker – curing', 900, 1250, 0.05, 0.8], ['Hardware sundries – nails, binding wire, PVC', 1500, 4000, 0, 1],
      ['Drawing prints & photocopies', 300, 800, 0, 1], ['Site watchman (monthly)', 8000, 9000, 0.05, 1],
    ],
  };
  function genExpenses(p) {
    const end = projEnd(p);
    // one-time start items
    const permit = roundTo(p.area * 8.5, 50);
    payments.push({ id: nid('PY'), pid: p.id, date: addDays(p.start, -6), amount: permit, kind: 'expense', cat: 'misc', desc: 'Building permit fee – Grama Panchayat', mode: 'Bank Transfer', paidBy: 'p1' });
    payments.push({ id: nid('PY'), pid: p.id, date: addDays(p.start, -4), amount: 6850, kind: 'expense', cat: 'misc', desc: 'KSEB temporary electricity connection', mode: 'UPI', paidBy: 'p1' });
    payments.push({ id: nid('PY'), pid: p.id, date: p.start, amount: 12500, kind: 'expense', cat: 'misc', desc: 'Bhoomi pooja & foundation ceremony', mode: 'Cash', paidBy: 'p1' });
    const jcbHrs = between(8, 14);
    payments.push({ id: nid('PY'), pid: p.id, date: addDays(p.start, 1), amount: jcbHrs * 1400, kind: 'expense', cat: 'equipment', desc: `JCB – foundation excavation (${jcbHrs} hrs @ ₹1,400)`, mode: 'Cash', paidBy: 'p1' });
    for (const cat of ['transport', 'equipment', 'misc']) {
      const share = { transport: 0.04, equipment: 0.04, misc: 0.06 }[cat];
      const target = finalCost(p) * share;
      let cum = payments.filter((x) => x.pid === p.id && x.cat === cat).reduce((s, x) => s + x.amount, 0);
      for (let d = addDays(p.start, between(3, 6)); d <= end; d = addDays(d, between(4, 8))) {
        if (!isWorkDay(d)) continue;
        const ph = progressAt(p, d) / (p.status === 'completed' ? 1 : 1);
        const want = target * progressAt(p, addDays(d, 5));
        let guard = 0;
        while (cum < want && guard++ < 3) {
          const opts = EXP[cat].filter(([, , , lo, hi]) => ph >= lo && ph <= hi);
          if (!opts.length) break;
          const [desc, lo, hi] = pick(opts);
          const amount = roundTo(between(lo, hi), 50);
          payments.push({ id: nid('PY'), pid: p.id, date: d, amount, kind: 'expense', cat, desc, mode: amount >= 5000 ? 'UPI' : 'Cash', paidBy: 'p1' });
          cum += amount;
        }
      }
    }
  }

  // ---------- supplier payments ----------
  function genSupplierPayments(p) {
    const end = projEnd(p);
    const sids = [...new Set(materialReceipts.filter((m) => m.pid === p.id).map((m) => m.sid))];
    for (const sid of sids) {
      const bills = materialReceipts.filter((m) => m.pid === p.id && m.sid === sid);
      let paid = 0;
      const lastDay = p.status === 'completed' ? addDays(end, 30) : DATA_DATE;
      for (let d = addDays(bills[0].date, between(9, 14)); d <= lastDay; d = addDays(d, between(12, 16))) {
        if (dow(d) === 0) d = addDays(d, 1);
        const due = bills.filter((b) => b.date <= addDays(d, -10)).reduce((s, b) => s + b.amount, 0) - paid;
        if (due < 10000) continue;
        let pay = R() < 0.3 ? roundTo(due * 0.8, 5000) : Math.floor(due / 1000) * 1000;
        if (pay <= 0) continue;
        payments.push({
          id: nid('PY'), pid: p.id, date: d, amount: pay, kind: 'supplier', cat: 'materials', sid,
          desc: `Payment to ${supplierOf(sid).name}`, mode: pay >= 50000 ? (R() < 0.25 ? 'Cheque' : 'Bank Transfer') : 'UPI', paidBy: 'p1',
        });
        paid += pay;
      }
    }
    // completed project: the tiles dealer's retention (₹35,000) is still unpaid
    if (p.status === 'completed') {
      const tilePays = payments.filter((x) => x.pid === p.id && x.sid === 's6');
      const last = tilePays[tilePays.length - 1];
      if (last) {
        const hold = Math.min(35000, last.amount);
        last.amount -= hold;
        if (last.amount <= 0) payments.splice(payments.indexOf(last), 1);
      }
    }
  }

  // ---------- income + funding of every payment ----------
  const STAGES = [
    [0, 0.10, 'Agreement advance'], [0.12, 0.15, 'Foundation & basement'], [0.35, 0.20, 'Ground floor roof slab'],
    [0.55, 0.20, 'Superstructure complete'], [0.72, 0.15, 'Plastering complete'], [0.9, 0.15, 'Flooring & finishing'],
    [1.0, 0.05, 'Handover'],
  ];
  function dateWhenProgress(p, frac) {
    for (let d = p.start; d <= projEnd(p); d = addDays(d, 1)) if (progressAt(p, d) >= frac - 1e-9) return d;
    return null;
  }
  const EXTRA_RECEIPTS = [
    ['P3', 'p2', '2026-12-02', 150000, 'Additional capital – roof slab'],
    ['P2', 'p4', '2026-12-07', 200000, 'Additional capital – first floor finishing'],
  ];
  function genFunding(p) {
    // client stage payments (revenue)
    for (const [th, pct, label] of STAGES) {
      let d;
      if (th === 0) d = addDays(p.start, -10);
      else if (th === 1.0) d = p.status === 'completed' ? addDays(p.actualEnd, 6) : null;
      else { const hit = dateWhenProgress(p, th); d = hit ? addDays(hit, 4) : null; }
      if (!d || d > DATA_DATE) continue;
      receipts.push({ id: nid('RC'), pid: p.id, person: p.client, date: d, amount: Math.round(p.contract * pct), type: 'revenue', mode: 'Bank Transfer', ref: `Stage: ${label}`, note: label });
    }
    // partners' opening capital
    for (const [person, amt] of p.partners.initial) {
      receipts.push({ id: nid('RC'), pid: p.id, person, date: addDays(p.start, -8), amount: amt, type: 'investment', mode: 'Bank Transfer', ref: 'Opening capital', note: 'Opening capital' });
    }
    // other money received this season
    for (const [pid, person, date, amount, note] of EXTRA_RECEIPTS) {
      if (pid === p.id) receipts.push({ id: nid('RC'), pid, person, date, amount, type: 'investment', mode: 'Bank Transfer', ref: note, note });
    }
    // walk through payments in date order, allocating whose money paid for each
    const pays = payments.filter((x) => x.pid === p.id).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1));
    const bal = {};
    const recs = () => receipts.filter((r) => r.pid === p.id).sort((a, b) => (a.date < b.date ? -1 : 1));
    let rIdx = 0; let rList = recs();
    let topupTurn = 0;
    for (const pay of pays) {
      // credit receipts dated up to this payment
      while (rIdx < rList.length && rList[rIdx].date <= pay.date) { const r = rList[rIdx++]; bal[r.person] = (bal[r.person] || 0) + r.amount; }
      const pool = Object.values(bal).reduce((s, v) => s + v, 0);
      if (pool < pay.amount + 25000) {
        const who = p.partners.topup[topupTurn++ % p.partners.topup.length];
        const amt = Math.max(100000, Math.ceil((pay.amount + 50000) / 50000) * 50000);
        const r = { id: nid('RC'), pid: p.id, person: who, date: pay.date, amount: amt, type: 'investment', mode: 'Bank Transfer', ref: 'Additional capital', note: 'Additional capital' };
        receipts.push(r);
        bal[who] = (bal[who] || 0) + amt;
        // every receipt dated up to this payment (the new one included) is already credited
        rList = recs(); rIdx = rList.filter((x) => x.date <= pay.date).length;
      }
      const cands = Object.entries(bal).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
      const funding = [];
      if (pay.amount <= 25000 || cands.length === 1) {
        let left = pay.amount;
        const order = cands.length > 1 && R() < 0.4 ? [cands[1], cands[0], ...cands.slice(2)] : cands;
        for (const [person, v] of order) {
          if (left <= 0) break;
          const take = Math.min(left, v);
          funding.push({ person, amount: take }); left -= take;
        }
      } else {
        const n = Math.min(cands.length, pay.amount > 100000 ? 3 : 2);
        const top = cands.slice(0, n);
        const tot = top.reduce((s, [, v]) => s + v, 0);
        let left = pay.amount;
        top.forEach(([person, v], i) => {
          let take = i === top.length - 1 ? left : Math.min(v, roundTo(pay.amount * v / tot, 100));
          take = Math.min(take, v, left);
          if (take > 0) { funding.push({ person, amount: take }); left -= take; }
        });
        for (const [person, v] of cands.slice(n)) {
          if (left <= 0) break;
          const take = Math.min(left, v); funding.push({ person, amount: take }); left -= take;
        }
      }
      for (const f of funding) bal[f.person] -= f.amount;
      pay.funding = funding;
      // paid by: usually the owner handles cash; sometimes a partner pays directly from his own account
      if (pay.kind === 'supplier' && funding.length === 1 && funding[0].person !== 'p1' && !funding[0].person.startsWith('c') && R() < 0.35) pay.paidBy = funding[0].person;
      else if (pay.kind === 'expense' && R() < 0.12) pay.paidBy = pick(['p2', 'p3', 'p4']);
    }
  }

  // ---------- run ----------
  for (const p of projects) genMaterials(p);
  genAttendance();
  genWages();
  for (const p of projects) genExpenses(p);
  for (const p of projects) genSupplierPayments(p);
  for (const p of projects) genFunding(p);

  const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  materialReceipts.sort(byDate); payments.sort(byDate); receipts.sort(byDate); adjustments.sort(byDate);

  // strip generator-only fields
  const cleanProjects = projects.map(({ costFactor, partners, ...rest }) => rest);

  const BUDGET_SPLIT = { materials: 0.52, labour: 0.34, transport: 0.04, equipment: 0.04, misc: 0.06 };
  const projectBudgets = {};
  for (const p of projects) {
    projectBudgets[p.id] = {};
    for (const [k, v] of Object.entries(BUDGET_SPLIT)) projectBudgets[p.id][k] = roundTo(p.budget * v, 1000);
    const diff = p.budget - Object.values(projectBudgets[p.id]).reduce((s, v) => s + v, 0);
    projectBudgets[p.id].materials += diff;
    projectBudgets[p.id].transport += projectBudgets[p.id].equipment; delete projectBudgets[p.id].equipment;
  }

  // ---------- equipment & transport: who was paid ----------
  // One regular driver / hire firm per vehicle or machine, as a small builder in Kollam would use.
  const HIRE = [
    [/^Tipper/, 'Tipper lorry', 'Shibu K. (driver)', 'KL-02 BC 4417 · 94471 30982'],
    [/^Pickup van/, 'Pickup van', 'Anoop R. (driver)', 'KL-02 AR 7720 · 95265 11843'],
    [/^Lorry hire/, 'Lorry', 'Vinod Kumar (driver)', 'KL-02 Y 3186 · 94472 60518'],
    [/^Autorickshaw/, 'Goods autorickshaw', 'Saji (driver)', 'KL-02 AL 9054 · 97455 20871'],
    [/^Mini lorry/, 'Mini lorry', 'Biju Thomas (driver)', 'KL-02 BH 2260 · 90483 77215'],
    [/^JCB/, 'JCB backhoe loader', 'Rajan – Kollam Earth Movers', 'KL-02 BA 6631 · 94470 56123'],
    [/^Concrete mixer/, 'Concrete mixer & vibrator', 'Ganapathy Rentals, Kottiyam', '94963 40712'],
    [/^Centering/, 'Centering & shuttering', "St. Antony's Centering Works, Kundara", '94474 81236'],
    [/^Scaffolding/, 'Scaffolding', "St. Antony's Centering Works, Kundara", '94474 81236'],
    [/^Tile cutter/, 'Tile cutter & grinder', 'Ganapathy Rentals, Kottiyam', '94963 40712'],
    [/^Water pump/, 'Water pump', 'Ganapathy Rentals, Kottiyam', '94963 40712'],
    [/^Drilling/, 'Drilling machine & breaker', 'Ganapathy Rentals, Kottiyam', '94963 40712'],
  ];
  for (const pay of payments) {
    if (pay.cat !== 'transport' && pay.cat !== 'equipment') continue;
    pay.cat = 'transport';
    const h = HIRE.find(([re]) => re.test(pay.desc));
    if (h) { pay.vehicle = h[1]; pay.paidTo = h[2]; pay.paidToInfo = h[3]; }
  }

  // the current week uses the daily wages entry: one total per site and date, for the workers who worked. Today is left to be entered.
  let paidUpTo = DATA_DATE; while (dow(paidUpTo) !== 6) paidUpTo = addDays(paidUpTo, -1);
  const dayPay = {};
  for (let i = attendance.length - 1; i >= 0; i--) {
    const a = attendance[i]; if (a.date <= paidUpTo) continue;
    if (a.date === DATA_DATE || !a.wage) { attendance.splice(i, 1); continue; }
    const k = a.pid + a.date; const pay = (dayPay[k] ||= { id: `DW${a.pid}${a.date.replace(/-/g, '')}`, pid: a.pid, date: a.date, amount: 0, n: 0, kind: 'wages', cat: 'labour', mode: 'Cash', common: true });
    pay.amount += a.wage; pay.n++; a.wage = 0; a.day = pay.id;
  }
  for (const { n, ...pay } of Object.values(dayPay)) payments.push({ ...pay, desc: `Daily wages – ${n} worker${n === 1 ? '' : 's'}` });

  const data = {
    DATA_DATE, people, categories, suppliers, materials, projects: cleanProjects, projectBudgets, workers,
    assignments: assignments.map(([wid, pid, from, to], i) => ({ id: `AS${i + 1}`, wid, pid, from, to: to === DATA_DATE ? null : to })),
    materialReceipts, attendance, payments, adjustments, receipts, rateOn, HOLIDAYS: [...HOLIDAYS],
  };
  root.CF_SEED = data;
  if (typeof module !== 'undefined') module.exports = data;
})(typeof window !== 'undefined' ? window : globalThis);
