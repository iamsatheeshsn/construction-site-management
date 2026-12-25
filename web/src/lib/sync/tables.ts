// How each kind of record is kept in the database, and the shape the app uses for it.
import type { Prisma } from "@/generated/prisma/client";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Wire = Record<string, any>;
export type Tx = Prisma.TransactionClient;
type Spec = { model: keyof Tx & string; sql: string; toWire: (row: any) => Wire; toDb: (rec: Wire) => Wire };

const day = (d: Date) => d.toISOString().slice(0, 10);
const dayOrNull = (d: Date | null) => (d ? day(d) : null);
const date = (s?: string | null) => (s ? new Date(`${s}T00:00:00Z`) : null);
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const txt = (v: unknown) => (v === undefined || v === null || v === "" ? null : String(v));

// In this order, so a record is always saved after the ones it refers to.
export const TABLES: Record<string, Spec> = {
  categories: {
    model: "budgetCategory", sql: "budget_categories",
    toWire: (c) => ({ en: c.name, ml: c.nameMl ?? c.name, share: Number(c.share), color: c.color, custom: c.custom, pos: c.position }),
    toDb: (r) => ({ name: r.en, nameMl: txt(r.ml), share: r.share ?? 0, color: r.color, custom: !!r.custom }),
  },
  people: {
    model: "person", sql: "people",
    toWire: (p) => ({ name: p.name, role: p.role, phone: p.phone, place: p.place, address: p.address, notes: p.notes }),
    toDb: (r) => ({ name: r.name, role: r.role, phone: txt(r.phone), place: txt(r.place), address: txt(r.address), notes: txt(r.notes) }),
  },
  suppliers: {
    model: "supplier", sql: "suppliers",
    toWire: (s) => ({ name: s.name, contact: s.contact, phone: s.phone, address: s.address, gstin: s.gstin, deals: s.deals }),
    toDb: (r) => ({ name: r.name, contact: txt(r.contact), phone: txt(r.phone), address: txt(r.address), gstin: txt(r.gstin), deals: txt(r.deals) }),
  },
  materials: {
    model: "material", sql: "materials",
    toWire: (m) => ({ name: m.name, short: m.shortName, ml: m.nameMl ?? m.name, group: m.groupName, unit: m.unit, rate: num(m.rate), supplier: m.supplierId }),
    toDb: (r) => ({ name: r.name, shortName: r.short, nameMl: txt(r.ml), groupName: r.group, unit: r.unit, rate: r.rate || null, supplierId: txt(r.supplier) }),
  },
  projects: {
    model: "site", sql: "sites",
    toWire: (s) => ({
      name: s.name, location: s.location, area: s.areaSqFt, desc: s.description, client: s.clientId, start: day(s.start), expectedEnd: dayOrNull(s.expectedEnd), actualEnd: dayOrNull(s.actualEnd),
      status: s.status, progress: s.progress, budget: Number(s.budget), ...(s.budgets ? { budgets: Object.fromEntries(s.budgets.map((b: any) => [b.categoryId, Number(b.amount)])) } : {}),
    }),
    toDb: (r) => ({ name: r.name, location: r.location, areaSqFt: r.area ? Math.round(r.area) : null, description: txt(r.desc), clientId: r.client, start: date(r.start), expectedEnd: date(r.expectedEnd), actualEnd: date(r.actualEnd), status: r.status, progress: Math.round(r.progress ?? 0), budget: r.budget }),
  },
  // photos and documents: what they are. Their content is sent separately (see lib/files.ts); `up` says that the server has it.
  files: {
    model: "storedFile", sql: "files",
    toWire: (f) => ({ kind: f.kind, pid: f.siteId ?? undefined, doc: f.docType ?? undefined, name: f.name, mime: f.mime, size: f.size, w: f.width ?? undefined, h: f.height ?? undefined, date: day(f.date), up: !!f.storageKey }),
    toDb: (r) => ({ kind: r.kind, siteId: txt(r.pid), docType: txt(r.doc), name: r.name, mime: r.mime, size: Math.round(r.size), width: r.w ? Math.round(r.w) : null, height: r.h ? Math.round(r.h) : null, date: date(r.date) }),
  },
  workers: {
    model: "worker", sql: "workers",
    toWire: (w) => ({ name: w.name, trade: w.trade, wage: Number(w.dailyWage), phone: w.phone, joined: dayOrNull(w.joined), from: w.homeTown, pic: w.photoFileId ?? undefined }),
    toDb: (r) => ({ name: r.name, trade: r.trade, dailyWage: r.wage, phone: txt(r.phone), joined: date(r.joined), homeTown: txt(r.from), photoFileId: txt(r.pic) }),
  },
  assignments: {
    model: "assignment", sql: "site_assignments",
    toWire: (a) => ({ wid: a.workerId, pid: a.siteId, from: day(a.fromDate), to: dayOrNull(a.toDate) }),
    toDb: (r) => ({ workerId: r.wid, siteId: r.pid, fromDate: date(r.from), toDate: date(r.to) }),
  },
  materialReceipts: {
    model: "materialReceipt", sql: "material_receipts",
    toWire: (m) => ({
      pid: m.siteId, sid: m.supplierId ?? "none", date: day(m.date), invoice: m.invoiceNo ?? "", vehicle: m.vehicleNo ?? "", note: m.note ?? "", amount: Number(m.amount), opening: m.opening, bill: m.billFileId ?? undefined,
      items: [{ mat: m.materialId, qty: Number(m.quantity), unit: m.unit, rate: Number(m.rate), amount: Number(m.amount) }],
    }),
    toDb: (r) => ({
      siteId: r.pid, supplierId: !r.sid || r.sid === "none" ? null : r.sid, date: date(r.date), invoiceNo: txt(r.invoice), vehicleNo: txt(r.vehicle), note: txt(r.note), amount: r.amount, opening: !!r.opening, billFileId: txt(r.bill),
      materialId: txt(r.items[0].mat), quantity: r.items[0].qty || 0, unit: txt(r.items[0].unit), rate: r.items[0].rate || 0,
    }),
  },
  payments: {
    model: "payment", sql: "payments",
    toWire: (p) => ({
      pid: p.siteId, kind: p.kind, cat: p.categoryId, date: day(p.date), amount: Number(p.amount), mode: p.mode, ref: p.reference, desc: p.description, notes: p.notes,
      sid: p.supplierId ?? (p.kind === "supplier" ? "none" : undefined), rid: p.materialReceiptId ?? undefined, wid: p.workerId ?? undefined,
      vehicle: p.vehicle, paidTo: p.paidTo, paidToInfo: p.paidToInfo, paidBy: p.paidById, opening: p.opening, bill: p.billFileId ?? undefined,
      funding: (p.funding ?? []).map((f: any) => ({ person: f.personId, amount: Number(f.amount) })),
    }),
    toDb: (r) => ({
      siteId: r.pid, kind: r.kind, categoryId: r.cat, date: date(r.date), amount: r.amount, mode: r.mode, reference: txt(r.ref), description: txt(r.desc), notes: txt(r.notes),
      supplierId: !r.sid || r.sid === "none" ? null : r.sid, materialReceiptId: txt(r.rid), workerId: txt(r.wid), vehicle: txt(r.vehicle), paidTo: txt(r.paidTo), paidToInfo: txt(r.paidToInfo), paidById: txt(r.paidBy), opening: !!r.opening, billFileId: txt(r.bill),
    }),
  },
  receipts: {
    model: "fundReceipt", sql: "fund_receipts",
    toWire: (r) => ({ pid: r.siteId, person: r.personId, date: day(r.date), amount: Number(r.amount), type: r.type, mode: r.mode, ref: r.reference, note: r.note, opening: r.opening, payId: r.paymentId ?? undefined }),
    toDb: (r) => ({ siteId: r.pid, personId: r.person, date: date(r.date), amount: r.amount, type: r.type, mode: r.mode, reference: txt(r.ref), note: txt(r.note), opening: !!r.opening, paymentId: txt(r.payId) }),
  },
  adjustments: {
    model: "advanceRecovery", sql: "advance_recoveries",
    toWire: (r) => ({ pid: r.siteId, wid: r.workerId, date: day(r.date), amount: Number(r.amount), kind: "recovery", desc: r.note, payId: r.paymentId ?? undefined }),
    toDb: (r) => ({ siteId: r.pid, workerId: r.wid, date: date(r.date), amount: r.amount, note: txt(r.desc), paymentId: txt(r.payId) }),
  },
  attendance: {
    model: "attendance", sql: "attendance",
    toWire: (a) => ({ pid: a.siteId, wid: a.workerId, date: day(a.date), status: a.status, wage: Number(a.wage), amt: a.amount === null ? undefined : Number(a.amount), day: a.wagesPaymentId ?? undefined }),
    toDb: (r) => ({ siteId: r.pid, workerId: r.wid, date: date(r.date), status: r.status, wage: r.wage ?? 0, amount: r.amt ?? null, wagesPaymentId: txt(r.day) }),
  },
};

export const RANK = Object.fromEntries(Object.keys(TABLES).map((t, i) => [t, i]));
export const INCLUDE: Record<string, any> = { projects: { budgets: true }, payments: { funding: true } };
export const table = (tx: Tx, name: string) => tx[TABLES[name].model] as any;
export const wire = (name: string, row: any): Wire => ({ id: row.id, ...TABLES[name].toWire(row), _ts: row.createdAt.getTime(), rev: row.rev });
