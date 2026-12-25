// Backups: every record in one compressed file, read back and checked, with a copy of every photo and document beside it.
// Not in a backup: PIN codes and logins. After a restore the owner chooses a new PIN.
import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { promisify } from "node:util";
import { gunzip, gzip } from "node:zlib";
import { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { key as fileKey, partsOf, sizeOf } from "./files";
import type { makeClient } from "./make-client";
import { backupStorage, storage, type Storage } from "./storage";
import type { Tx } from "./sync/tables";
import { siteTotals, type SiteTotals } from "./totals";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Client = ReturnType<typeof makeClient>;
type Row = Record<string, any>;
export type Entry = { name: string; at: number; day: string; size: number; sha256: string; rev: number; counts: Record<string, number>; files: number; filesLeft: number; filesLost: number };
type Head = { app: "constructflow"; version: 1; at: number; rev: number; counts: Record<string, number>; totals: SiteTotals[] };

// In this order, so a record is always restored after the ones it refers to. A test fails if a table is forgotten here.
export const BACKED_UP = ["User", "SyncState", "BudgetCategory", "Person", "Supplier", "Material", "Site", "SiteBudget", "StoredFile", "Worker", "Assignment", "MaterialReceipt", "Payment", "PaymentFunding", "FundReceipt", "AdvanceRecovery", "Attendance", "ActivityEntry", "SyncChange"] as const;
export const LEFT_OUT = ["Session", "PinReset", "LoginAttempt"];
const model = (tx: Tx | Client, name: string) => (tx as any)[name[0].toLowerCase() + name.slice(1)];

const zip = promisify(gzip); const unzip = promisify(gunzip);
const sha = (d: Uint8Array) => createHash("sha256").update(d).digest("hex");
const INDEX = "index.json"; const dbKey = (name: string) => `db/${name}`;
const IST = 5.5 * 3600_000; // days are counted in Indian time, wherever the server is
export const istDay = (at: number) => new Date(at + IST).toISOString().slice(0, 10);
const istHour = (at: number) => new Date(at + IST).getUTCHours();

export async function list(store: Storage = backupStorage()): Promise<Entry[]> {
  const data = await store.get(INDEX); return data ? JSON.parse(Buffer.from(data).toString("utf8")) : [];
}

async function pack(tx: Tx, at: number) {
  const lines: string[] = []; const counts: Record<string, number> = {};
  for (const name of BACKED_UP) {
    const rows: Row[] = await model(tx, name).findMany(); counts[name] = rows.length;
    for (const { pinHash: _pin, ...row } of rows) lines.push(JSON.stringify([name, Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null))]));
  }
  const state = await tx.syncState.findUnique({ where: { id: 1 } });
  const head: Head = { app: "constructflow", version: 1, at, rev: state?.rev ?? 0, counts, totals: await siteTotals(tx) };
  return { head, data: await zip([JSON.stringify(head), ...lines].join("\n")) };
}

// Opens a backup and checks that it is complete.
export async function unpack(data: Uint8Array, sha256?: string): Promise<{ head: Head; rows: Record<string, Row[]> }> {
  if (sha256 && sha(data) !== sha256) throw new Error("This backup file is damaged: it is not the file that was saved.");
  let text: string; try { text = (await unzip(data)).toString("utf8"); } catch { throw new Error("This backup file is damaged or incomplete."); }
  const [first, ...lines] = text.split("\n"); const head = JSON.parse(first) as Head;
  if (head.app !== "constructflow" || head.version !== 1) throw new Error("This is not a ConstructFlow backup.");
  const rows: Record<string, Row[]> = Object.fromEntries(BACKED_UP.map((n) => [n, []]));
  for (const l of lines) { const [name, row] = JSON.parse(l); rows[name].push(row); }
  for (const n of BACKED_UP) if (rows[n].length !== head.counts[n]) throw new Error(`This backup file is not complete (${n}).`);
  return { head, rows };
}

async function each<T>(items: T[], fn: (x: T) => Promise<void>) {
  const rest = items.slice(); await Promise.all(Array.from({ length: 6 }, async () => { for (let x = rest.shift(); x !== undefined; x = rest.shift()) await fn(x); }));
}
type Stored = { id: string; size: number; mime: string };
// Copies what the other side does not have yet. A complete file never changes, so it is copied once.
async function copyFiles(files: Stored[], from: Storage, to: Storage, until = Infinity) {
  let left = 0; let lost = 0; let done = 0;
  await each(files, async (f) => {
    if (Date.now() > until) { left++; return; }
    for (const part of partsOf(f)) {
      const k = fileKey(f, part); const want = sizeOf(f, part); const there = await to.size(k);
      if (there && (want === null || there === want)) continue;
      const data = await from.get(k); if (!data || (want !== null && data.length !== want)) { lost++; return; }
      await to.put(k, data);
    }
    done++;
  });
  return { done, left, lost };
}

// Kept: every backup of today, the last one of each of the past 30 days, and the last one of each of the past 12 months.
export function keep(all: Entry[], now: number): Set<string> {
  const names = new Set<string>(); const seen = new Set<string>(); const today = istDay(now); const from = istDay(now - 30 * 864e5); const year = istDay(now - 365 * 864e5);
  for (const e of [...all].sort((a, b) => b.at - a.at)) {
    const month = e.day.slice(0, 7); const firstOfDay = !seen.has(e.day); const firstOfMonth = !seen.has(month); seen.add(e.day); seen.add(month);
    if (!names.size || e.day === today || (e.day >= from && firstOfDay) || (e.day >= year && firstOfMonth)) names.add(e.name);
  }
  return names;
}

export type Outcome = { ok: true; entry: Entry } | { ok: false; busy: true };
const running = globalThis as unknown as { cfBackup?: Promise<Outcome>; cfLast?: { at: number; read: number } };

// seconds: how long photos may be copied for. What is left is copied by the next backup.
export function makeBackup({ seconds = 240, now = Date.now() } = {}): Promise<Outcome> {
  running.cfBackup ??= make(seconds, now).finally(() => { running.cfBackup = undefined; });
  return running.cfBackup;
}
async function make(seconds: number, at: number): Promise<Outcome> {
  const store = backupStorage(); const until = Date.now() + seconds * 1000;
  // one snapshot, so no entry is half in the backup. The lock stops a second server from making one at the same time.
  return db().$transaction(async (tx) => {
    const [{ got }] = await tx.$queryRaw<{ got: unknown }[]>`SELECT GET_LOCK(CONCAT('cf-backup-', DATABASE()), 0) AS got`;
    if (Number(got) !== 1) return { ok: false, busy: true } as const;
    try {
      const { head, data } = await pack(tx, at);
      const stored = await tx.storedFile.findMany({ where: { storageKey: { not: null } }, select: { id: true, size: true, mime: true } });
      const stamp = new Date(at + IST).toISOString(); const name = `constructflow-${stamp.slice(0, 10)}-${stamp.slice(11, 19).replace(/:/g, "")}.json.gz`;
      await store.put(dbKey(name), data);
      const back = await store.get(dbKey(name)); if (!back) throw new Error("The backup could not be read back."); await unpack(back, sha(data));
      const files = stored.length ? await copyFiles(stored, storage(), store, until) : { done: 0, left: 0, lost: 0 };
      const entry: Entry = { name, at, day: istDay(at), size: data.length, sha256: sha(data), rev: head.rev, counts: head.counts, files: files.done, filesLeft: files.left, filesLost: files.lost };
      const all = [...(await list(store)).filter((e) => e.name !== name), entry]; const kept = keep(all, at);
      await store.put(INDEX, Buffer.from(JSON.stringify(all.filter((e) => kept.has(e.name)), null, 1)));
      for (const e of all) if (!kept.has(e.name)) await store.remove(dbKey(e.name));
      running.cfLast = { at, read: Date.now() };
      return { ok: true, entry } as const;
    } finally {
      await tx.$executeRaw`DO RELEASE_LOCK(CONCAT('cf-backup-', DATABASE()))`;
    }
  }, { isolationLevel: "RepeatableRead", timeout: (seconds + 120) * 1000, maxWait: 15_000 });
}

// Today's backup is made after 2 at night, or as soon as the server runs again. It is made again when photos were left over.
export async function daily(now = Date.now()): Promise<Outcome | null> {
  const last = (await list()).sort((a, b) => b.at - a.at)[0];
  if (last && !last.filesLeft && (last.day === istDay(now) || istHour(now) < 2)) return null;
  if (!last && !(await db().site.count())) return null; // nothing to keep yet
  return makeBackup({ now });
}

// When the last backup was made, for the alert in the app: 0 = never, null = not known.
export async function lastBackup(): Promise<number | null> {
  const c = running.cfLast; if (c && Date.now() - c.read < 600_000) return c.at;
  try { const at = Math.max(0, ...(await list()).map((e) => e.at)); running.cfLast = { at, read: Date.now() }; return at; } catch { return null; }
}

export async function readBackup(name: string, store: Storage = backupStorage()): Promise<Uint8Array | null> {
  return /^constructflow-[\d-]+\.json\.gz$/.test(name) ? store.get(dbKey(name)) : null;
}

// Puts a backup into an EMPTY database. It never writes over records.
export async function restore(client: Client, data: Uint8Array, { from, to, sha256 }: { from: Storage; to: Storage; sha256?: string }) {
  const { head, rows } = await unpack(data, sha256);
  for (const n of BACKED_UP) if (await model(client, n).count()) throw new Error("This database already holds records. A backup is only restored into an empty database.");
  const totals = await client.$transaction(async (tx) => {
    for (const n of BACKED_UP) {
      // a new number for this database, so every device fetches the restored records
      const list = n === "SyncState" ? rows[n].map((r) => ({ ...r, book: randomUUID() })) : rows[n];
      for (let i = 0; i < list.length; i += 500) await model(tx, n).createMany({ data: list.slice(i, i + 500) });
      if ((await model(tx, n).count()) !== head.counts[n]) throw new Error(`Not everything was restored (${n}).`);
    }
    const now = await siteTotals(tx); if (JSON.stringify(now) !== JSON.stringify(head.totals)) throw new Error("The restored totals are not the same as in the backup.");
    return now;
  }, { timeout: 300_000, maxWait: 15_000 });
  const stored = rows.StoredFile.filter((f) => f.storageKey) as Stored[]; const files = await copyFiles(stored, from, to);
  return { head, totals, files };
}
export const allModels = () => Object.values(Prisma.ModelName) as string[];
