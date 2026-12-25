// Reports against the server's own totals, and backups that are really restored into another database.
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { loadBook, type Book } from "@/lib/book";
import { rules } from "@/lib/rules";
import { loadSample, SEED } from "@/lib/sample";
import { FIGURES, siteTotals } from "@/lib/totals";
import { freshTestDb } from "./helpers/test-db";

/* eslint-disable @typescript-eslint/no-explicit-any */
let a: any; let b: any; let dir: string; let url: string; let cookie = "";
let B: typeof import("@/lib/backup"); let ST: typeof import("@/lib/storage");
const PDF = Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(rules.FILE_PART + 500, 7)]);
const NOW = Date.UTC(2026, 11, 25, 6); // 11:30 in India
const req = (p: string, o: any = {}) => new Request(`http://localhost:3000/api/${p}`, { method: o.method ?? "GET", headers: { host: "localhost:3000", origin: "http://localhost:3000", "content-type": "application/json", ...(o.cookie === "" ? {} : { cookie: o.cookie ?? cookie }), ...(o.headers ?? {}) }, body: o.method === "POST" ? "{}" : undefined });

beforeAll(async () => {
  const [x, y] = [await freshTestDb("constructflow_backup_test"), await freshTestDb("constructflow_restore_test")]; a = x.client; b = y.client; url = x.url;
  dir = mkdtempSync(path.join(tmpdir(), "cf-backup-"));
  for (const [k, v] of Object.entries({ DATABASE_URL: url, AUTH_SECRET: "x".repeat(40), FILES_DIR: path.join(dir, "files"), BACKUP_DIR: path.join(dir, "backups"), CRON_SECRET: "c".repeat(32), VERCEL: "", S3_ENDPOINT: "", S3_BUCKET: "", S3_ACCESS_KEY_ID: "", S3_SECRET_ACCESS_KEY: "" })) vi.stubEnv(k, v);
  delete (globalThis as any).cfDb; await loadSample(a);
  B = await import("@/lib/backup"); ST = await import("@/lib/storage");
  const { startSession, sessionCookie } = await import("@/lib/auth/session");
  await a.user.create({ data: { id: "u1", name: "ആശ Test", phone: "9000000001", pin: "7391", pinTemporary: false } }); cookie = sessionCookie(await startSession("u1", new Request("http://localhost:3000/"))).split(";")[0];
  await a.syncState.create({ data: { id: 1, rev: 7, book: "book-a" } });
  // figures the sample does not have: paise, an opening figure with no supplier, a deleted entry, earlier values in the log, a file
  await a.storedFile.create({ data: { id: "F1", kind: "document", siteId: "P1", docType: "contract", name: "കരാർ.pdf", mime: "application/pdf", size: PDF.length, date: new Date("2026-12-01"), storageKey: "files/F1" } });
  await ST.storage().put("files/F1/0", PDF.subarray(0, rules.FILE_PART)); await ST.storage().put("files/F1/1", PDF.subarray(rules.FILE_PART));
  await a.payment.create({ data: { id: "t1", siteId: "P1", kind: "expense", categoryId: "misc", date: new Date("2026-12-10"), amount: "123456789.37", mode: "Cash", billFileId: "F1" } });
  await a.payment.create({ data: { id: "t2", siteId: "P1", kind: "expense", categoryId: "misc", date: new Date("2026-12-10"), amount: "55.5", mode: "Cash", deletedAt: new Date("2026-12-11T01:02:03.456Z") } });
  await a.materialReceipt.create({ data: { id: "t3", siteId: "P2", date: new Date("2026-11-01"), amount: "4000.10", opening: true } });
  await a.activityEntry.create({ data: { id: "l1", userId: "u1", action: "edit", record: "payments", recordId: "t1", summary: "x", before: { amount: 5, funding: [] }, after: { amount: 6 }, rev: 6 } });
  await a.activityEntry.create({ data: { id: "l2", action: "delete", record: "payments", recordId: "t2", summary: "y", rev: 7 } });
}, 90_000);
afterAll(async () => { await (await import("@/lib/db")).db().$disconnect(); await a.$disconnect(); await b.$disconnect(); delete (globalThis as any).cfDb; vi.unstubAllEnvs(); rmSync(dir, { recursive: true, force: true }); });

describe("report totals", () => {
  const ranges = [{}, { from: "2026-12-01", to: "2026-12-25" }, { from: "2026-11-01", to: "2026-11-30" }, { from: "2026-01-01" }, { to: "2026-06-30" }];
  it.each(ranges)("are the same as the server's own totals %j", async (range: { from?: string; to?: string }) => {
    const book: Book = await loadBook(a, SEED.DATA_DATE); const db: any = { ...book.db };
    for (const tb of ["materialReceipts", "attendance", "payments", "adjustments", "receipts"]) db[tb] = db[tb].filter((x: any) => (!range.from || x.date >= range.from) && (!range.to || x.date <= range.to)); // as the Reports screen does
    const calc = rules.create(() => ({ ...book, db })); const own = await siteTotals(a, range); expect(own.length).toBe(db.projects.length); expect(own.some((x) => x.cost > 0)).toBe(true);
    for (const t of own) {
      const s: any = { ...calc.projectStats(t.id), profit: calc.pnl(t.id).profit };
      expect(Object.fromEntries(FIGURES.map((f) => [f, s[f]])), t.id).toEqual(Object.fromEntries(FIGURES.map((f) => [f, t[f]])));
      for (const [c, n] of Object.entries(t.costs)) expect(s.costs[c], `${t.id} ${c}`).toBe(n);
    }
  });
});

describe("backups", () => {
  it("know every table", () => expect([...B.BACKED_UP, ...B.LEFT_OUT].sort()).toEqual(B.allModels().sort()));

  it("are restored completely into an empty database", async () => {
    const made = await B.makeBackup({ now: NOW }); if (!made.ok) throw new Error("busy"); const { entry } = made;
    expect(entry).toMatchObject({ day: "2026-12-25", files: 1, filesLeft: 0, filesLost: 0 }); expect(entry.name).toBe("constructflow-2026-12-25-113000.json.gz");
    const data = (await B.readBackup(entry.name))!; const to = ST.storage({ FILES_DIR: path.join(dir, "restored") } as any);
    const { rows } = await B.unpack(data); expect(rows.User).toHaveLength(1); expect(rows.User[0]).not.toHaveProperty("pin");
    const r = await B.restore(b, data, { from: ST.backupStorage(), to, sha256: entry.sha256 }); expect(r.files).toEqual({ done: 1, left: 0, lost: 0 });
    expect(Buffer.concat([(await to.get("files/F1/0"))!, (await to.get("files/F1/1"))!]).equals(PDF)).toBe(true);
    for (const n of B.BACKED_UP) {
      const m = n[0].toLowerCase() + n.slice(1); const all = async (c: any) => (await c[m].findMany()).map((x: any) => JSON.stringify({ ...x, pin: null, ...(n === "SyncState" ? { book: "" } : {}) })).sort();
      const [was, is] = [await all(a), await all(b)]; expect(is, n).toEqual(was); if (n !== "SyncChange") expect(was.length, n).toBeGreaterThan(0);
    }
    expect((await b.syncState.findFirst()).book).not.toBe("book-a"); expect(await siteTotals(b)).toEqual(await siteTotals(a));
    await expect(B.restore(b, data, { from: ST.backupStorage(), to })).rejects.toThrow(/already holds records/);
  }, 60_000);

  it("notice a damaged or cut-off file", async () => {
    const [e] = await B.list(); const file = path.join(dir, "backups/db", e.name); const good = readFileSync(file);
    await expect(B.unpack(good.subarray(0, good.length - 40))).rejects.toThrow(/damaged/);
    const bad = Buffer.from(good); bad[bad.length >> 1] ^= 1; writeFileSync(file, bad); await expect(B.unpack((await B.readBackup(e.name))!, e.sha256)).rejects.toThrow(/damaged/); writeFileSync(file, good);
    expect(await B.readBackup("../index.json")).toBeNull();
  });

  it("say when a photo is missing on the server", async () => {
    await a.storedFile.create({ data: { id: "F2", kind: "photo", siteId: "P1", name: "x", mime: "image/jpeg", size: 10, date: new Date("2026-12-01"), storageKey: "files/F2" } });
    const r = await B.makeBackup({ now: NOW + 60_000 }); expect(r.ok && r.entry).toMatchObject({ files: 1, filesLost: 1 }); await a.storedFile.delete({ where: { id: "F2" } });
  });

  it("are made once a day, after 2 at night or when the server is back", async () => {
    const next = Date.UTC(2026, 11, 25, 19, 30); // 1:00 on the 26th in India
    expect(await B.daily(NOW + 3600_000)).toBeNull(); expect(await B.daily(next)).toBeNull();
    const r = await B.daily(next + 2 * 3600_000); expect(r?.ok && r.entry.day).toBe("2026-12-26"); expect(await B.daily(next + 3 * 3600_000)).toBeNull();
    expect(await B.lastBackup()).toBe(next + 2 * 3600_000);
  });

  it("keep 30 days and 12 months, and always the newest", () => {
    const day = 864e5; const all = Array.from({ length: 500 }, (_, i) => ({ name: `n${i}`, at: NOW - i * day, day: B.istDay(NOW - i * day) }) as any); all.push({ name: "early", at: NOW - 5 * day - 3600_000, day: B.istDay(NOW - 5 * day) });
    const k = B.keep(all, NOW); for (let i = 0; i <= 30; i++) expect(k.has(`n${i}`)).toBe(true); expect(k.has("early")).toBe(false);
    const months = all.filter((e) => k.has(e.name) && e.at < NOW - 31 * day); expect(months.length).toBe(new Set(months.map((e) => e.day.slice(0, 7))).size); expect(months.length).toBeGreaterThanOrEqual(11); expect(k.size).toBeLessThan(45);
    expect(B.keep([all[499]], NOW).size).toBe(1);
  });

  it("are only for the logged-in owner, and the timer needs its secret", async () => {
    const R = await import("@/app/api/backup/route"); const F = await import("@/app/api/backup/file/route"); const C = await import("@/app/api/cron/backup/route"); const T = await import("@/app/api/totals/route");
    for (const [h, p] of [[R.GET, "backup"], [F.GET, "backup/file"], [T.GET, "totals"]] as const) expect((await h(req(p, { cookie: "" }))).status).toBe(401);
    expect((await R.POST(req("backup", { method: "POST", cookie: "" }))).status).toBe(401);
    expect((await R.POST(req("backup", { method: "POST" }))).status).toBe(200); const { backups } = await (await R.GET(req("backup"))).json(); expect(backups.length).toBe(readdirSync(path.join(dir, "backups/db")).length);
    const got = await F.GET(req(`backup/file?name=${backups[0].name}`)); expect(got.status).toBe(200); expect((await B.unpack(new Uint8Array(await got.arrayBuffer()))).head.rev).toBe(7);
    expect((await F.GET(req("backup/file?name=../index.json"))).status).toBe(404); expect((await (await T.GET(req("totals"))).json()).rev).toBe(7);
    for (const h of [{}, { authorization: "Bearer " }, { authorization: "Bearer wrong" }]) expect((await C.GET(req("cron/backup", { cookie: "", headers: h }))).status).toBe(401);
    expect((await C.GET(req("cron/backup", { cookie: "", headers: { authorization: `Bearer ${"c".repeat(32)}` } }))).status).toBe(200);
    vi.stubEnv("CRON_SECRET", ""); expect((await C.GET(req("cron/backup", { cookie: "", headers: { authorization: "Bearer " } }))).status).toBe(401);
  });
});

describe("where backups are kept", () => {
  it("can be a private bucket of their own", async () => {
    const bucket = new Map<string, Buffer>(); const s = createServer((q, r) => { const c: Buffer[] = []; q.on("data", (x) => c.push(x)); q.on("end", () => {
      const d = bucket.get(q.url!); if (!q.headers.authorization) r.statusCode = 403; else if (q.method === "PUT") bucket.set(q.url!, Buffer.concat(c)); else if (q.method === "DELETE") { bucket.delete(q.url!); r.statusCode = 204; } else if (!d) r.statusCode = 404; else { r.setHeader("content-length", d.length); if (q.method === "GET") r.write(d); } r.end(); }); });
    await new Promise<void>((ok) => s.listen(0, "127.0.0.1", ok));
    try {
      const all: any = { BACKUP_S3_ENDPOINT: `http://127.0.0.1:${(s.address() as any).port}`, BACKUP_S3_BUCKET: "copies", BACKUP_S3_ACCESS_KEY_ID: "id", BACKUP_S3_SECRET_ACCESS_KEY: "secret", VERCEL: "1" };
      const st = ST.backupStorage(all); expect(await st.get("index.json")).toBeNull(); await st.put("db/a-1.json.gz", Buffer.from("abc")); expect([...bucket.keys()]).toEqual(["/copies/db/a-1.json.gz"]);
      expect(await st.size("db/a-1.json.gz")).toBe(3); expect(Buffer.from((await st.get("db/a-1.json.gz"))!).toString()).toBe("abc"); await st.remove("db/a-1.json.gz"); expect(bucket.size).toBe(0);
      expect(() => ST.backupStorage({ ...all, BACKUP_S3_BUCKET: "" })).toThrow(/BACKUP_S3_BUCKET missing/); expect(() => ST.backupStorage({ VERCEL: "1" } as any)).toThrow(/Backup storage is not set up/);
      for (const k of ["../x", "a/../b", "a/..", "/a", "a//b"]) await expect((async () => st.get(k))()).rejects.toThrow(/storage key/);
    } finally { await new Promise((ok) => s.close(ok)); }
  });
});
