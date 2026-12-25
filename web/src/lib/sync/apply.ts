// Takes one change made on a device and saves it, completely or not at all, and only once.
import "server-only";
import { randomUUID } from "node:crypto";
import { CATEGORIES, MATERIALS } from "@/lib/catalog";
import { db } from "@/lib/db";
import { rules } from "@/lib/rules";
import { INCLUDE, RANK, TABLES, table, wire, type Tx, type Wire } from "./tables";

export type Op = { tb: string; id: string; op: "set" | "del" | "back"; add?: boolean; base?: number; data?: Wire };
export type Change = { id: string; label: string; at: number; ops: Op[] };
export type Result = { id: string; ok: boolean; unused?: boolean; error?: string; later?: boolean };

class Refused extends Error {}
const ID = /^[\w-]{1,40}$/;
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null) || ((a ?? "") === "" && (b ?? "") === "");
// people, sites and lists: two devices may change different fields of one record, and both are kept. Money entries are kept or left out as a whole.
const BY_FIELD = new Set(["categories", "people", "suppliers", "materials", "workers", "projects", "files"]);

// The first time: the standard lists, and the owner as someone who can fund a site.
export async function prepare(user: { id: string; name: string }) {
  const state = await db().syncState.findUnique({ where: { id: 1 } });
  if (state) return state;
  await db().$transaction(async (tx) => {
    if (!(await tx.$executeRaw`INSERT IGNORE INTO sync_state (id, rev, book) VALUES (1, 1, ${randomUUID()})`)) return;
    await tx.budgetCategory.createMany({ data: CATEGORIES.map((c, position) => ({ ...c, position })), skipDuplicates: true });
    const made = Date.now();
    await tx.material.createMany({ data: MATERIALS.map((m, i) => ({ ...m, createdAt: new Date(made + i) })), skipDuplicates: true });
    if (!(await tx.person.count({ where: { role: "Owner", deletedAt: null } }))) await tx.person.create({ data: { id: "owner", name: user.name, role: "Owner", createdById: user.id } });
  });
  return (await db().syncState.findUnique({ where: { id: 1 } }))!;
}

export function readChange(value: unknown): Change | null {
  const c = value as Change;
  if (!c || typeof c !== "object" || !ID.test(String(c.id)) || !Array.isArray(c.ops) || !c.ops.length || c.ops.length > 500) return null;
  const ops: Op[] = [];
  for (const o of c.ops) {
    if (!o || !["set", "del", "back"].includes(o.op) || !ID.test(String(o.id)) || (o.op !== "back" && !Object.hasOwn(TABLES, String(o.tb)))) return null;
    if (o.op === "set" && (!o.data || typeof o.data !== "object")) return null;
    const known = o.op === "set" ? Object.fromEntries(Object.entries(o.data!).filter(([k]) => Object.hasOwn(rules.FIELDS[o.tb], k))) : undefined;
    ops.push({ tb: o.tb, id: o.id, op: o.op, add: !!o.add, base: Number(o.base) || 0, data: known });
  }
  return { id: c.id, label: String(c.label ?? "").slice(0, 300), at: Number(c.at) || 0, ops };
}

export async function applyChange(user: { id: string }, device: string, change: Change, skew: number): Promise<Result> {
  const now = Date.now(); const at = new Date(Math.min(now, change.at > 0 ? change.at + skew : now));
  try {
    return await db().$transaction((tx) => save(tx, user, device, change, at), { timeout: 30_000, maxWait: 15_000 });
  } catch (error) {
    if (error instanceof Refused) return { id: change.id, ok: false, error: error.message };
    if ((error as { code?: string }).code === "P2003") return { id: change.id, ok: false, error: "Something this entry needs is missing on the server." };
    console.error("sync", change.id, error);
    return { id: change.id, ok: false, later: true, error: "Something went wrong. Please try again." };
  }
}

async function save(tx: Tx, user: { id: string }, device: string, change: Change, at: Date): Promise<Result> {
  // one change at a time: this row stays locked until the change is finished
  await tx.$executeRaw`UPDATE sync_state SET rev = rev + 1 WHERE id = 1`;
  const { rev } = (await tx.syncState.findUnique({ where: { id: 1 } }))!;
  const before = await tx.syncChange.findUnique({ where: { id: change.id } });
  if (before) return { id: change.id, ok: true, unused: before.unused };

  const mark = { rev, editedAt: at, editedOn: device };
  const lastDay = new Date(Date.now() + 29.5 * 3600_000).toISOString().slice(0, 10); // tomorrow in India, so a phone's clock may be a little ahead
  let unused = false;
  const log = (action: string, tb: string, id: string, was: Wire | null, is: Wire | null) =>
    tx.activityEntry.create({ data: { id: randomUUID(), at, userId: user.id, action, record: tb, recordId: id, summary: change.label, before: was ?? undefined, after: is ?? undefined, changeId: change.id, rev } });
  const find = (tb: string, id: string) => table(tx, tb).findUnique({ where: { id }, include: INCLUDE[tb] });
  const remove = async (tb: string, row: Wire) => {
    await table(tx, tb).update({ where: { id: row.id }, data: { deletedAt: at, ...mark } });
    await log("delete", tb, row.id, wire(tb, row), null);
  };

  const skippedDays = new Set<string>(); const crew = new Map<string, Set<string>>();
  for (const o of [...change.ops].sort((a, b) => (RANK[a.tb] ?? 99) - (RANK[b.tb] ?? 99))) {
    if (o.op === "back") { await bringBack(o.id); continue; }
    const row = await find(o.tb, o.id); const was = row ? wire(o.tb, row) : null;
    // someone else changed it at a later time, and this device had not seen that
    const late = !!row && row.rev > (o.base ?? 0) && row.editedOn !== device && !!row.editedAt && at < row.editedAt;

    if (o.tb === "attendance") { // the workers of a day go with that day's wages
      const pay = (o.data?.day ?? was?.day) as string | undefined;
      if (pay && skippedDays.has(pay)) continue;
      if (o.op === "set" && pay) crew.set(pay, (crew.get(pay) ?? new Set()).add(o.id));
    }
    if (o.op === "del") {
      if (!row || row.deletedAt) continue;
      if (late) { unused = true; await log("unused", o.tb, o.id, null, { deleted: true }); if (was?.kind === "wages") skippedDays.add(o.id); continue; }
      await remove(o.tb, row); continue;
    }

    if (!row && !o.add) throw new Refused("Something this entry needs is missing on the server.");
    if (row?.deletedAt && !o.add) { unused = true; await log("unused", o.tb, o.id, null, o.data!); if (was?.kind === "wages") skippedDays.add(o.id); continue; }
    let data = o.data!;
    if (o.tb === "files" && row) data = Object.fromEntries(Object.entries(data).filter(([k]) => k === "name" || k === "doc")); // the content of a file never changes
    if (late && !row.deletedAt) {
      const newer = new Set<string>();
      if (BY_FIELD.has(o.tb)) for (const e of await tx.activityEntry.findMany({ where: { recordId: o.id, record: o.tb, action: "edit", at: { gt: at } } })) for (const k of Object.keys((e.after ?? {}) as Wire)) newer.add(k);
      if (newer.has("budget") || newer.has("budgets")) { newer.add("budget"); newer.add("budgets"); }
      const lost = Object.fromEntries(Object.entries(data).filter(([k, v]) => (!BY_FIELD.has(o.tb) || newer.has(k)) && !same(v, was![k])));
      data = BY_FIELD.has(o.tb) ? Object.fromEntries(Object.entries(data).filter(([k]) => !newer.has(k))) : {};
      if (Object.keys(lost).length) { unused = true; await log("unused", o.tb, o.id, null, lost); }
      if (was!.kind === "wages") skippedDays.add(o.id);
      if (!Object.keys(data).length) continue;
    }

    const rec: Wire = row && !row.deletedAt ? { ...was, ...data } : { ...data };
    const wrong = rules.checkRecord(o.tb, rec, lastDay); if (wrong) throw new Refused(wrong.msg);
    if (o.tb === "assignments" && !row && !rec.to && !(await joinSite(rec))) continue;

    const fields = { ...TABLES[o.tb].toDb(rec), ...mark, deletedAt: null };
    if (!row) await table(tx, o.tb).create({ data: { id: o.id, ...fields, createdAt: at, createdById: user.id, ...(o.tb === "categories" ? { position: 100 + (await tx.budgetCategory.count()) } : {}) } });
    else {
      const changed = Object.keys(data).filter((k) => !same(data[k], was![k]));
      if (!row.deletedAt && !changed.length) continue;
      await table(tx, o.tb).update({ where: { id: o.id }, data: { ...fields, ...(row.deletedAt ? { createdAt: at, createdById: user.id } : {}) } });
      if (!row.deletedAt) await log("edit", o.tb, o.id, Object.fromEntries(changed.map((k) => [k, was![k] ?? null])), Object.fromEntries(changed.map((k) => [k, data[k] ?? null])));
    }
    if (!row || row.deletedAt) await log("add", o.tb, o.id, null, null);
    if (o.tb === "projects" && data.budgets) {
      await tx.siteBudget.deleteMany({ where: { siteId: o.id } });
      await tx.siteBudget.createMany({ data: Object.entries(data.budgets as Record<string, number>).map(([categoryId, amount]) => ({ siteId: o.id, categoryId, amount })) });
    }
    if (o.tb === "payments" && (data.funding || row?.deletedAt)) {
      await tx.paymentFunding.deleteMany({ where: { paymentId: o.id } });
      await tx.paymentFunding.createMany({ data: ((rec.funding ?? []) as { person: string; amount: number }[]).map((f) => ({ paymentId: o.id, personId: f.person, amount: f.amount })) });
    }
  }
  // wages for one day entered on two devices: the later entry is kept with its own workers, not a mix of both
  for (const [pay, ids] of crew) for (const a of await tx.attendance.findMany({ where: { wagesPaymentId: pay, deletedAt: null, id: { notIn: [...ids] } } })) await remove("attendance", a);

  await tx.syncChange.create({ data: { id: change.id, userId: user.id, device, label: change.label, at, unused } });
  return { id: change.id, ok: true, unused };

  // a worker is on one site at a time
  async function joinSite(rec: Wire) {
    const open = await tx.assignment.findMany({ where: { workerId: rec.wid, deletedAt: null, toDate: null } });
    if (open.some((a) => a.siteId === rec.pid)) return false;
    for (const a of open) {
      const eve = new Date(Date.parse(rec.from) - 86400_000); const to = a.fromDate > eve ? a.fromDate : eve;
      await tx.assignment.update({ where: { id: a.id }, data: { toDate: to, ...mark } });
    }
    return true;
  }
  async function bringBack(deletedBy: string) {
    const gone = await tx.activityEntry.findMany({ where: { changeId: deletedBy, action: "delete" } });
    const rows: [string, Wire][] = [];
    for (const g of gone) { const row = await find(g.record, g.recordId); if (row) rows.push([g.record, row]); }
    if (!rows.length || !rows.every(([, r]) => r.deletedAt)) throw new Refused("This entry is already back.");
    for (const [tb, r] of rows) {
      if (tb === "payments" && r.kind === "wages" && (await tx.payment.count({ where: { siteId: r.siteId, kind: "wages", date: r.date, deletedAt: null } }))) throw new Refused("Wages are already entered for this date.");
      await table(tx, tb).update({ where: { id: r.id }, data: { deletedAt: null, ...mark } });
      await log("restore", tb, r.id, null, null);
    }
  }
}
