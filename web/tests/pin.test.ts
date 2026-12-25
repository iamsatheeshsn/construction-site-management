// Changing the PIN, and choosing a new one when it is forgotten.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { freshTestDb } from "./helpers/test-db";

const background: Promise<unknown>[] = [];
vi.mock("next/server", async (original) => ({ ...(await original<object>()), after: (fn: () => Promise<unknown>) => void background.push(fn()) }));
const mail = vi.hoisted(() => ({ links: [] as string[] }));
vi.mock("@/lib/messages", () => ({ messagesReady: () => true, sendResetLink: async (_phone: string, link: string) => void mail.links.push(link) }));

const PHONE = "9447123456"; const PIN = "2749";
let client: Awaited<ReturnType<typeof freshTestDb>>["client"];
let pinHash = "";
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
  const t = await freshTestDb("constructflow_pin_test"); client = t.client;
  process.env.DATABASE_URL = t.url; process.env.APP_URL = "https://app.test"; process.env.AUTH_SECRET = "test-key-".repeat(5);
  pinHash = await (await import("@/lib/auth/pin")).hashPin(PIN, { N: 1024, r: 8, p: 1 });
});
beforeEach(async () => {
  mail.links.length = 0;
  await client.pinReset.deleteMany(); await client.session.deleteMany(); await client.loginAttempt.deleteMany(); await client.user.deleteMany();
  await client.user.create({ data: { id: "u1", name: "Owner", phone: PHONE, pinHash } });
});
afterAll(async () => { await client.$disconnect(); await (await import("@/lib/db")).db().$disconnect(); });

describe("changing the PIN", () => {
  it("needs the current one, refuses easy ones, and logs out the other devices without erasing them", async () => {
    const phone = await signIn(); const laptop = await signIn();
    const change = (current: string, next: string) => send("pin", { current, next }, { cookie: laptop });
    expect((await change("0000", "6028")).status).toBe(400);
    for (const easy of ["12", "abcd", "1111", "1234", "3456", "9447"]) expect((await change(PIN, easy)).status, easy).toBe(400); // 3456 and 9447 are parts of the phone number
    expect((await change(PIN, "6028")).status).toBe(200);
    const r = await send("me", undefined, { cookie: phone });
    expect([r.status, (await r.json()).erase]).toEqual([401, false]);
    expect((await send("me", undefined, { cookie: laptop })).status).toBe(200);
    expect([(await login()).status, (await login("6028")).status]).toEqual([401, 200]);
  });
  it("cannot be used to guess the PIN on a device left open", async () => {
    const cookie = await signIn(); let last = 0;
    for (let i = 0; i < 6; i++) last = (await send("pin", { current: "0000", next: "6028" }, { cookie })).status;
    expect(last).toBe(429);
    expect((await send("pin", { current: PIN, next: "6028" }, { cookie })).status).toBe(429);
  });
  it("still works, and unlocks the number, when a stranger has locked it", async () => {
    const cookie = await signIn();
    for (let i = 0; i < 11; i++) await login("0000", { ip: `9.9.9.${i}` });
    expect((await login()).status).toBe(429);
    expect((await send("pin", { current: PIN, next: "6028" }, { cookie })).status).toBe(200);
    expect((await login("6028")).status).toBe(200);
  });
});

describe("forgotten PIN", () => {
  const ask = async (phone = PHONE) => { const r = await send("forgot", { phone }); await Promise.all(background.splice(0)); return r; };
  const tokenOf = (link: string) => link.split("token=")[1];
  it("sends a link to the account only, and never says whether the account exists", async () => {
    const a = await ask("+91 94471 23456"); const b = await ask("9000000000");
    expect([a.status, b.status]).toEqual([200, 200]); expect(await a.json()).toEqual(await b.json());
    expect(mail.links).toHaveLength(1); expect(mail.links[0]).toMatch(/^https:\/\/app\.test\/#\/reset\?token=/);
  });
  it("the link sets a new PIN once, unlocks the number and logs out every device", async () => {
    const cookie = await signIn(); for (let i = 0; i < 11; i++) await login("0000", { ip: `9.9.9.${i}` });
    await ask(); const token = tokenOf(mail.links[0]);
    expect((await send("reset", { token, pin: "1111" })).status).toBe(400);
    const both = await Promise.all(["6028", "8306"].map((pin) => send("reset", { token, pin })));
    expect(both.map((r) => r.status).sort()).toEqual([200, 400]);
    expect((await send("me", undefined, { cookie })).status).toBe(401);
    expect((await login(both[0].status === 200 ? "6028" : "8306")).status).toBe(200);
  });
  it("an old link does not work", async () => {
    await ask(); await client.pinReset.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await send("reset", { token: tokenOf(mail.links[0]), pin: "6028" })).status).toBe(400);
    expect((await send("reset", { token: "", pin: "6028" })).status).toBe(400);
  });
  it("stops after 3 requests in an hour", async () => {
    for (let i = 0; i < 3; i++) await ask();
    expect((await ask()).status).toBe(429); expect(mail.links).toHaveLength(3);
  });
});
