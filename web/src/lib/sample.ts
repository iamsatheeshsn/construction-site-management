// Puts the prototype's sample data into an empty database, for development and tests only.
import { createRequire } from "node:module";
import path from "node:path";
import type { makeClient } from "./make-client";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const SEED = createRequire(path.join(process.cwd(), "package.json"))("./scripts/sample/data.js") as any;

const d = (s: string | null) => (s ? new Date(`${s}T00:00:00Z`) : null);

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function loadSample(client: ReturnType<typeof makeClient>) {
  if (await client.site.count()) throw new Error("This database already holds sites. Sample data is only for an empty database.");
  // records with the same date keep the order they have in the sample
  let n = 0; const made = () => ({ createdAt: new Date(Date.UTC(2025, 0, 1) + n++ * 1000) });
  await client.$transaction(async (tx) => {
    await tx.person.createMany({ data: SEED.people.map((p: any) => ({ id: p.id, name: p.name, role: p.role, phone: p.phone, place: p.place, ...made() })) });
    await tx.budgetCategory.createMany({ data: SEED.categories.map((c: any, position: number) => ({ id: c.id, name: c.en, nameMl: c.ml, color: c.color, share: c.share, position, ...made() })) });
    await tx.supplier.createMany({ data: SEED.suppliers.map((s: any) => ({ id: s.id, name: s.name, contact: s.contact, phone: s.phone, address: s.address, gstin: s.gstin, deals: s.deals, ...made() })) });
    await tx.material.createMany({ data: SEED.materials.map((m: any) => ({ id: m.id, name: m.name, shortName: m.short, nameMl: m.ml, groupName: m.group, unit: m.unit, supplierId: m.supplier, ...made() })) });
    await tx.worker.createMany({ data: SEED.workers.map((w: any) => ({ id: w.id, name: w.name, trade: w.trade, dailyWage: w.wage, phone: w.phone, homeTown: w.from, joined: d(w.joined), ...made() })) });
    await tx.site.createMany({ data: SEED.projects.map((p: any) => ({ id: p.id, name: p.name, location: p.location, areaSqFt: p.area, start: d(p.start), expectedEnd: d(p.expectedEnd), actualEnd: d(p.actualEnd), status: p.status, progress: p.progress, budget: p.budget, clientId: p.client, ...made() })) });
    await tx.siteBudget.createMany({ data: Object.entries(SEED.projectBudgets).flatMap(([siteId, b]) => Object.entries(b as Record<string, number>).map(([categoryId, amount]) => ({ siteId, categoryId, amount }))) });
    await tx.assignment.createMany({ data: SEED.assignments.map((a: any) => ({ id: a.id, workerId: a.wid, siteId: a.pid, fromDate: d(a.from), toDate: d(a.to), ...made() })) });
    await tx.materialReceipt.createMany({ data: SEED.materialReceipts.map((m: any) => ({ id: m.id, siteId: m.pid, supplierId: m.sid, materialId: m.items[0].mat, date: d(m.date), quantity: m.items[0].qty, unit: m.items[0].unit, rate: m.items[0].rate, amount: m.amount, invoiceNo: m.invoice, vehicleNo: m.vehicle, note: m.note || null, ...made() })) });
    await tx.fundReceipt.createMany({ data: SEED.receipts.map((r: any) => ({ id: r.id, siteId: r.pid, personId: r.person, date: d(r.date), amount: r.amount, type: r.type, mode: r.mode, reference: r.ref, note: r.note, ...made() })) });
    await tx.payment.createMany({ data: SEED.payments.map((p: any) => ({ id: p.id, siteId: p.pid, kind: p.kind, categoryId: p.cat, date: d(p.date), amount: p.amount, mode: p.mode, description: p.desc, supplierId: p.sid, workerId: p.wid, vehicle: p.vehicle, paidTo: p.paidTo, paidToInfo: p.paidToInfo, paidById: p.paidBy, ...made() })) });
    // the prototype pays expenses from the common project fund, so only the other kinds carry a person
    await tx.paymentFunding.createMany({ data: SEED.payments.filter((p: any) => p.kind !== "expense").flatMap((p: any) => (p.funding || []).map((f: any) => ({ paymentId: p.id, personId: f.person, amount: f.amount }))) });
    await tx.attendance.createMany({ data: SEED.attendance.map((a: any) => ({ id: a.id, siteId: a.pid, workerId: a.wid, date: d(a.date), status: a.status, wage: a.wage, amount: a.amt, wagesPaymentId: a.day, ...made() })) });
    await tx.advanceRecovery.createMany({ data: SEED.adjustments.map((a: any) => ({ id: a.id, siteId: a.pid, workerId: a.wid, date: d(a.date), amount: a.amount, note: a.desc, ...made() })) });
  }, { timeout: 60_000 });
}
