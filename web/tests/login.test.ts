// Nothing can be read or saved without a login, and repeated wrong attempts are blocked.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { freshTestDb } from "./helpers/test-db";

const background: Promise<unknown>[] = [];
vi.mock("next/server", async (original) => ({ ...(await original<object>()), after: (fn: () => Promise<unknown>) => void background.push(fn()) }));
const mail = vi.hoisted(() => ({ links: [] as string[] }));
vi.mock("@/lib/messages", () => ({ messagesReady: () => true, sendResetLink: async (_phone: string, link: string) => void mail.links.push(link) }));

const PHONE = "9447123456"; const PIN = "2749";
let client: Awaited<ReturnType<typeof freshTestDb>>["client"];
type Handler = (request: Request) => Promise<Response>;
const route = async (name: string) => (await import(`../src/app/api/auth/${name}/route.ts`)) as Record<string, Handler>;

type Options = { cookie?: string; ip?: string; headers?: Record<string, string>; raw?: string };
const request = (name: string, body?: unknown, o: Options = {}) =>
  new Request(`https://app.test/api/auth/${name}`, {
    method: body === undefined ? "GET" : "POST", body: body === undefined ? undefined : o.raw ?? JSON.stringify(body),
    headers: { host: "app.test", origin: "https://app.test", "content-type": "application/json", "x-forwarded-for": o.ip ?? "1.1.1.1", ...(o.cookie ? { cookie: o.cookie } : {}), ...o.headers },
  });
const send = async (name: string, body?: unknown, o?: Options) => (await route(name))[body === undefined ? "GET" : "POST"](request(name, body, o));
const login = (pin = PIN, o?: Options) => send("login", { phone: PHONE, pin }, o);
const cookieOf = (r: Response) => (r.headers.get("set-cookie") ?? "").split(";")[0];
const signIn = async () => { const r = await login(); expect(r.status).toBe(200); return cookieOf(r); };

beforeAll(async () => {
  const t = await freshTestDb("constructflow_login_test"); client = t.client;
  process.env.DATABASE_URL = t.url; process.env.APP_URL = "https://app.test";
});
beforeEach(async () => {
  mail.links.length = 0;
  await client.pinReset.deleteMany(); await client.session.deleteMany(); await client.loginAttempt.deleteMany(); await client.user.deleteMany();
  await client.user.create({ data: { id: "u1", name: "Owner", phone: PHONE, pin: PIN, pinTemporary: false } });
});
afterAll(async () => { await client.$disconnect(); await (await import("@/lib/db")).db().$disconnect(); });

describe("every address of the server", () => {
  const root = path.join(process.cwd(), "src/app/api");
  const files = readdirSync(root, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("route.ts")).map((f) => f.replaceAll("\\", "/"));
  const open = ["auth/forgot/route.ts", "auth/login/route.ts", "auth/reset/route.ts", "cron/backup/route.ts", "health/route.ts"];
  it("needs a login, except the few that cannot", () => {
    expect(existsSync(root)).toBe(true);
    for (const f of files.filter((x) => !open.includes(x))) {
      const made = [...readFileSync(path.join(root, f), "utf8").matchAll(/export (?:const|async function|function) (GET|POST|PUT|PATCH|DELETE)\b(.*)/g)];
      expect(made.length, f).toBeGreaterThan(0);
      for (const m of made) expect(m[2], `${f} ${m[1]}`).toMatch(/^ = ownerRoute\(/);
    }
    expect(files.filter((f) => open.includes(f)).sort()).toEqual(open);
  });
  it("refuses calls with no login or an invented one", async () => {
    for (const cookie of [undefined, "__Host-cf_session=made-up", "__Host-cf_session="]) {
      expect((await send("me", undefined, { cookie })).status).toBe(401);
      expect((await send("devices", undefined, { cookie })).status).toBe(401);
      for (const n of ["devices", "pin", "logout"]) expect((await send(n, {}, { cookie })).status, n).toBe(401);
    }
  });
});

describe("login", () => {
  it("works with the right PIN, however the number is typed, and keeps no usable device key in the database", async () => {
    const r = await login(); const set = r.headers.get("set-cookie")!;
    for (const part of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/"]) expect(set).toContain(part);
    expect(await (await send("me", undefined, { cookie: cookieOf(r) })).json()).toEqual({ name: "Owner", phone: PHONE });
    const saved = JSON.stringify([await client.session.findMany(), await client.user.findMany()]);
    expect(saved).not.toContain(cookieOf(r).split("=")[1]);
    for (const phone of ["+91 94471 23456", "0 9447 123456", "94471-23456"]) expect((await send("login", { phone, pin: PIN })).status, phone).toBe(200);
  });
  it("gives the same answer for a wrong PIN and an unknown number", async () => {
    const a = await login("0000"); const b = await send("login", { phone: "9000000000", pin: PIN });
    expect([a.status, b.status]).toEqual([401, 401]); expect(await a.json()).toEqual(await b.json());
  });
  it("blocks after 5 wrong tries, even with the right PIN, and only for that place", async () => {
    for (let i = 0; i < 5; i++) expect((await login("0000")).status).toBe(401);
    expect((await login()).status).toBe(429);
    expect((await login(PIN, { ip: "2.2.2.2" })).status).toBe(200);
    await client.loginAttempt.updateMany({ data: { at: new Date(Date.now() - 16 * 60_000) } });
    expect((await login()).status).toBe(200);
  });
  it("20 tries sent at the same moment do not get past the limit", async () => {
    const all = await Promise.all(Array.from({ length: 20 }, () => login("0000")));
    expect(all.filter((r) => r.status === 401).length).toBeLessThanOrEqual(5);
  });
  it("locks the number after 10 wrong tries from anywhere, for good, and a right PIN starts the count again", async () => {
    const from = (pin: string, i: number) => login(pin, { ip: `9.9.9.${i}` });
    for (let i = 0; i < 9; i++) expect((await from("0000", i)).status).toBe(401);
    expect((await from(PIN, 50)).status).toBe(200);
    for (let i = 0; i < 10; i++) expect((await from("0000", i + 100)).status).toBe(401);
    expect((await from(PIN, 60)).status).toBe(429);
    await client.loginAttempt.updateMany({ data: { at: new Date(Date.now() - 20 * 86_400_000) } });
    expect((await from(PIN, 61)).status).toBe(429);
  }, 30_000);
  it("an unknown number gives the same answers, so it cannot be used to find accounts", async () => {
    const answers = async (phone: string) => { const a = []; for (let i = 0; i < 11; i++) a.push(await (await send("login", { phone, pin: "0000" }, { ip: `8.8.8.${i}` })).json()); return a; };
    expect(await answers("9000000000")).toEqual(await answers(PHONE));
  }, 30_000);
  it("refuses other websites and odd input", async () => {
    expect((await login(PIN, { headers: { origin: "https://evil.test" } })).status).toBe(403);
    expect((await login(PIN, { headers: { "content-type": "text/plain" } })).status).toBe(403);
    expect((await send("login", {}, { raw: "{" })).status).toBe(400);
    expect((await send("login", { phone: { gt: "" }, pin: { gt: "" } })).status).toBe(400);
  });
});

describe("temporary PIN", () => {
  const first = async (next?: string, pin = PIN) => send("login", { phone: PHONE, pin, next });
  beforeEach(() => client.user.updateMany({ data: { pinTemporary: true } }));
  it("opens nothing until the owner has chosen another PIN", async () => {
    const r = await first(); expect([r.status, await r.json(), r.headers.get("set-cookie")]).toEqual([200, { temporary: true }, null]);
    expect(await client.session.count()).toBe(0);
    for (const bad of [PIN, "12", "abcd", "12345"]) { const x = await first(bad); expect([x.status, (await x.json()).field], bad).toEqual([400, "next"]); }
    expect((await first("6028", "0000")).status).toBe(401); expect(await client.session.count()).toBe(0);
    const ok = await first("6028"); expect(ok.status).toBe(200); expect((await send("me", undefined, { cookie: cookieOf(ok) })).status).toBe(200);
    expect(await client.user.findFirst({ select: { pin: true, pinTemporary: true } })).toEqual({ pin: "6028", pinTemporary: false }); // readable in the table, as the owner wants
    expect([(await login()).status, (await login("6028")).status]).toEqual([401, 200]);
  });
  it("is replaced only once, even when two devices try at the same moment", async () => {
    const both = await Promise.all([first("6028"), first("8306")]); expect(both.map((r) => r.status).sort()).toEqual([200, 401]);
  });
  it("ends a login that is still open, and an account without a PIN cannot log in", async () => {
    await client.user.updateMany({ data: { pinTemporary: false } }); const cookie = await signIn();
    await client.user.updateMany({ data: { pinTemporary: true } }); expect((await send("me", undefined, { cookie })).status).toBe(401);
    await client.user.updateMany({ data: { pin: null } }); for (const pin of ["", "null", "0000"]) expect([400, 401]).toContain((await first("6028", pin)).status);
  });
  it("can also be typed into the table by hand, and is otherwise the end of the phone number, which the owner cannot keep", async () => {
    await client.$executeRaw`DELETE FROM users`; await client.$executeRaw`INSERT INTO users (id, name, phone, pin, updatedAt) VALUES ('u9', 'By hand', ${PHONE}, '0417', NOW())`;
    expect(await (await first(undefined, "0417")).json()).toEqual({ temporary: true });
    const { temporaryPin } = await import("@/lib/auth/pin"); expect(temporaryPin(PHONE)).toBe("3456");
    await client.user.updateMany({ data: { pin: "3456" } }); expect(await (await first("3456", "3456")).json()).toEqual({ error: "Choose another PIN than the temporary one.", field: "next" });
    expect((await first("6028", "3456")).status).toBe(200);
  });
});

describe("staying logged in", () => {
  it("stops after 60 days without use, and use renews it", async () => {
    const cookie = await signIn();
    await client.session.updateMany({ data: { lastSeenAt: new Date(Date.now() - 2 * 86_400_000), expiresAt: new Date(Date.now() + 1000) } });
    expect((await send("me", undefined, { cookie })).headers.get("set-cookie")).toContain("Max-Age=5184000");
    expect((await client.session.findFirstOrThrow()).expiresAt.getTime()).toBeGreaterThan(Date.now() + 59 * 86_400_000);
    await client.session.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    const r = await send("me", undefined, { cookie });
    expect([r.status, (await r.json()).erase]).toEqual([401, false]);
  });
  it("logout ends it for good", async () => {
    const cookie = await signIn();
    expect((await send("logout", {}, { cookie })).status).toBe(200);
    expect((await send("me", undefined, { cookie })).status).toBe(401);
  });
  it("a lost phone is logged out from another device and told to erase its records", async () => {
    const phone = await signIn(); const laptop = await signIn();
    const { devices } = await (await send("devices", undefined, { cookie: laptop })).json();
    expect(devices).toHaveLength(2);
    const lost = devices.find((d: { current: boolean }) => !d.current);
    expect((await send("devices", { id: lost.id }, { cookie: laptop })).status).toBe(200);
    const r = await send("me", undefined, { cookie: phone });
    expect([r.status, (await r.json()).erase]).toEqual([401, true]);
    expect(r.headers.get("set-cookie")).toBeNull(); // told again if this answer is lost
    expect((await send("me", undefined, { cookie: laptop })).status).toBe(200);
  });
  it("logging in again on the same device replaces its old login", async () => {
    const cookie = await signIn(); await login(PIN, { cookie });
    expect(await client.session.count({ where: { endedAt: null } })).toBe(1);
  });
  it("nobody can log out a device of another account", async () => {
    const mine = await signIn();
    await client.user.create({ data: { id: "u2", name: "Other", phone: "9000000001" } });
    await client.session.create({ data: { id: "s2", userId: "u2", tokenHash: "x".repeat(64), device: "", expiresAt: new Date(Date.now() + 1e6) } });
    expect((await send("devices", { id: "s2" }, { cookie: mine })).status).toBe(404);
    expect((await client.session.findUniqueOrThrow({ where: { id: "s2" } })).endedAt).toBeNull();
  });
});
