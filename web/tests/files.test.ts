// Photos and documents: private, complete or not there at all, in a folder or in S3-type storage.
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { freshTestDb } from "./helpers/test-db";

/* eslint-disable @typescript-eslint/no-explicit-any */
const H = { origin: "http://localhost:3000", host: "localhost:3000" }; const PART = 1024 * 1024; const today = new Date().toISOString().slice(0, 10);
const jpeg = (n: number) => { const d = new Uint8Array(n).map((_, i) => (i * 7) % 251); d.set([0xff, 0xd8, 0xff, 0xe0]); return d; };
const pdf = (n: number) => { const d = new Uint8Array(n).fill(65); d.set(new TextEncoder().encode("%PDF-1.7")); return d; };

describe.each(["folder", "s3"])("files kept in: %s", (kind) => {
  let client: Awaited<ReturnType<typeof freshTestDb>>["client"]; let files: any; let sync: any; let cookie = ""; let dir = ""; let s3: Server; let n = 0;
  const bucket = new Map<string, Buffer>(); const calls: (string | undefined)[] = [];
  const call = (method: string, id: string, part?: string | number, body?: Uint8Array, o: any = {}) => files[method](new Request(`http://localhost:3000/api/files/${id}${part === undefined ? "" : `?part=${part}`}`, {
    method, headers: { ...H, cookie, "content-type": body ? "application/octet-stream" : "application/json", ...(body ? { "content-length": String(body.length) } : {}), ...o }, body: body ? (body as BodyInit) : method === "POST" ? "{}" : undefined })) as Promise<Response>;
  const send = async (ops: any[], since = 0, id = `ch${++n}`) => (await (await sync.POST(new Request("http://localhost:3000/api/sync", { method: "POST", headers: { ...H, cookie, "content-type": "application/json" }, body: JSON.stringify({ device: "phone", since, now: Date.now(), changes: ops.length ? [{ id, label: "x", at: Date.now(), ops }] : [] }) }))).json()) as any;
  const meta = (id: string, o: any = {}) => ({ tb: "files", id, op: "set", add: true, data: { kind: "document", pid: "S1", doc: "contract", name: "Contract", mime: "image/jpeg", size: 1000, w: 10, h: 10, date: today, ...o } });

  beforeAll(async () => {
    const t = await freshTestDb(`constructflow_files_${kind}_test`); client = t.client; vi.resetModules();
    vi.stubEnv("DATABASE_URL", t.url); vi.stubEnv("AUTH_SECRET", "x".repeat(40)); dir = mkdtempSync(path.join(tmpdir(), "cf-files-")); vi.stubEnv("FILES_DIR", dir);
    s3 = createServer((q, r) => { const b: Buffer[] = []; q.on("data", (x) => b.push(x)); q.on("end", () => {
      calls.push(q.headers.authorization); const k = q.url!; const d = bucket.get(k);
      if (q.method === "PUT") { bucket.set(k, Buffer.concat(b)); r.end(); } else if (!d) { r.statusCode = 404; r.end(); } else { r.setHeader("content-length", d.length); r.end(q.method === "HEAD" ? undefined : d); }
    }); });
    await new Promise<void>((ok) => s3.listen(0, "127.0.0.1", ok));
    if (kind === "s3") for (const [k, v] of Object.entries({ S3_ENDPOINT: `http://127.0.0.1:${(s3.address() as any).port}`, S3_BUCKET: "private", S3_REGION: "ap-south-1", S3_ACCESS_KEY_ID: "id", S3_SECRET_ACCESS_KEY: "secret" })) vi.stubEnv(k, v);
    files = await import("@/app/api/files/[id]/route"); sync = await import("@/app/api/sync/route");
    const { startSession, sessionCookie } = await import("@/lib/auth/session");
    await client.user.create({ data: { id: "u1", name: "Asha Test", phone: "9000000001", pinTemporary: false } }); cookie = sessionCookie(await startSession("u1", new Request("http://localhost:3000/"))).split(";")[0];
    await send([{ tb: "people", id: "C1", op: "set", add: true, data: { name: "Client", role: "Client" } }, { tb: "projects", id: "S1", op: "set", add: true, data: { name: "Villa", location: "Kollam", client: "C1", start: today, status: "active", progress: 0, budget: 1000 } }]);
  });
  afterAll(async () => { await client.$disconnect(); await (await import("@/lib/db")).db().$disconnect(); delete (globalThis as any).cfDb; await new Promise((ok) => s3.close(ok)); rmSync(dir, { recursive: true, force: true }); vi.unstubAllEnvs(); });

  it("sends a large PDF in parts, continues after a break, and gives back the same bytes", async () => {
    const d = pdf(2 * PART + 321); expect((await send([meta("F1", { mime: "application/pdf", size: d.length })])).results[0].ok).toBe(true);
    expect(await (await call("POST", "F1")).json()).toEqual({ missing: [0, 1, 2] });
    expect((await call("PUT", "F1", 0, d.slice(0, PART))).status).toBe(200); expect((await call("PUT", "F1", 2, d.slice(2 * PART))).status).toBe(200);
    expect((await call("GET", "F1", 0)).status).toBe(404); // not complete, so it cannot be opened
    expect(await (await call("POST", "F1")).json()).toEqual({ missing: [1] });
    const before = await send([]); expect(before.recs.files.find((f: any) => f.id === "F1").up).toBe(false);
    await call("PUT", "F1", 1, d.slice(PART, 2 * PART)); expect(await (await call("POST", "F1")).json()).toEqual({ missing: [] });
    const got = await Promise.all([0, 1, 2].map(async (p) => new Uint8Array(await (await call("GET", "F1", p)).arrayBuffer()))); expect(Buffer.compare(Buffer.concat(got), Buffer.from(d))).toBe(0);
    const news = await send([], before.rev); expect(news.recs.files).toMatchObject([{ id: "F1", up: true }]); // the other device is told
  });
  it("keeps the small picture beside a photo, and never replaces a complete file", async () => {
    await send([meta("F2", { kind: "photo" })]); await call("PUT", "F2", 0, jpeg(1000)); expect(await (await call("POST", "F2")).json()).toEqual({ missing: ["thumb"] });
    await call("PUT", "F2", "thumb", jpeg(50)); expect(await (await call("POST", "F2")).json()).toEqual({ missing: [] });
    const other = jpeg(1000); other[500] = 9; await call("PUT", "F2", 0, other); expect(new Uint8Array(await (await call("GET", "F2", 0)).arrayBuffer())[500]).toBe(jpeg(1000)[500]);
  });
  it("does not answer without a login, to another website, or for an invented file", async () => {
    const keep = cookie; for (const c of ["", "__Host-cf_session=made-up"]) { cookie = c; for (const [m, b] of [["GET"], ["PUT", jpeg(1000)], ["POST"]] as const) expect((await call(m, "F2", 0, b)).status, `${m} ${c}`).toBe(401); } cookie = keep;
    expect((await call("PUT", "F2", 0, jpeg(1000), { origin: "https://evil.test" })).status).toBe(403);
    expect((await call("GET", "nothing", 0)).status).toBe(404); for (const p of ["9", "-1", "../0", "", "thumb/x"]) expect((await call("GET", "F2", p)).status, p).toBe(404);
    const h = (await call("GET", "F2", 0)).headers; expect([h.get("cache-control"), h.get("content-type"), h.get("content-disposition")]).toEqual(["private, no-store", "application/octet-stream", "attachment"]);
  });
  it("refuses what is not a photo or PDF, is cut short, or is too large", async () => {
    await send([meta("F3")]); const html = new Uint8Array(1000).fill(60);
    expect((await call("PUT", "F3", 0, html)).status).toBe(400); expect((await call("PUT", "F3", 0, jpeg(999))).status).toBe(400); expect((await call("PUT", "F3", 0, jpeg(PART + 1))).status).toBe(413); expect((await call("PUT", "F3", "thumb", jpeg(300 * 1024))).status).toBe(400);
    expect(await (await call("POST", "F3")).json()).toEqual({ missing: [0, "thumb"] });
    for (const o of [{ size: 16 * PART }, { size: 0 }, { mime: "text/html" }, { kind: "virus" }, { pid: undefined }]) expect((await send([meta("F4", o)])).results[0].ok, JSON.stringify(o)).toBe(false);
  });
  it("only the name can be changed, and a deleted file can be brought back", async () => {
    const s = await send([{ tb: "files", id: "F2", op: "set", base: 1e6, data: { name: "New name", size: 5, mime: "application/pdf" } }]); expect(s.recs.files.find((f: any) => f.id === "F2")).toMatchObject({ name: "New name", size: 1000, mime: "image/jpeg", up: true });
    await send([{ tb: "files", id: "F2", op: "del", base: 1e6 }], 0, "gone1"); expect((await call("GET", "F2", 0)).status).toBe(404);
    await send([{ id: "gone1", op: "back" }]); expect((await call("GET", "F2", 0)).status).toBe(200);
  });
  it("a bill goes with its expense, in one change", async () => {
    const pay = { tb: "payments", id: "P1", op: "set", add: true, data: { pid: "S1", kind: "expense", cat: "misc", date: today, amount: 5, mode: "Cash", desc: "Tea", bill: "B1" } };
    expect((await send([pay])).results[0].ok).toBe(false); const r = await send([pay, meta("B1", { kind: "bill" })]); expect([r.results[0].ok, r.recs.payments[0].bill]).toEqual([true, "B1"]);
  });
  it("is kept where it should be", () => {
    const inFolder = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => /F1.0$/.test(f)).length;
    expect([inFolder, bucket.has("/private/files/F1/0"), calls.every((c) => c?.startsWith("AWS4-HMAC-SHA256"))]).toEqual(kind === "folder" ? [1, false, true] : [0, true, true]);
  });
});

it("says clearly when the storage is only half set up, or the host cannot keep files", async () => {
  const { storage } = await import("@/lib/storage");
  expect(() => storage({ S3_BUCKET: "b" } as any)).toThrow(/S3_ENDPOINT/); expect(() => storage({ VERCEL: "1" } as any)).toThrow(/S3 settings/);
  await expect(async () => storage({ FILES_DIR: "x" } as any).get("../.env")).rejects.toThrow("Not a storage key");
});
