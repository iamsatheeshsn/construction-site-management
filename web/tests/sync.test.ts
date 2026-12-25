// Entries sent by a phone and a laptop: saved once, kept in step, and never lost.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { freshTestDb } from "./helpers/test-db";

/* eslint-disable @typescript-eslint/no-explicit-any */
let client: Awaited<ReturnType<typeof freshTestDb>>["client"];
let POST: (r: Request) => Promise<Response>; let cookie = "";
const NOW = Date.now(); let n = 0;
const day = (back = 0) => new Date(NOW - back * 86400_000).toISOString().slice(0, 10);

type Op = { tb?: string; id: string; op: string; add?: boolean; base?: number; data?: any };
const set = (tb: string, id: string, data: any, base = 0): Op => ({ tb, id, op: "set", data, base });
const add = (tb: string, id: string, data: any): Op => ({ tb, id, op: "set", add: true, data });
const change = (ops: Op[], at = Date.now(), id = `c${++n}`) => ({ id, label: `Change ${id}`, at, ops });

// a phone or laptop with its own copy of the records
class Device {
  rev = 0; book = ""; recs: Record<string, Record<string, any>> = {}; log: any[] = []; answer: any;
  constructor(public name: string) {}
  async send(changes: any[] = [], extra: any = {}) {
    const res = await POST(new Request("http://localhost:3000/api/sync", { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost:3000", host: "localhost:3000", cookie }, body: JSON.stringify({ device: this.name, book: this.book, since: this.rev, now: Date.now(), changes, ...extra }) }));
    this.answer = { status: res.status, ...(await res.json()) };
    return this.answer;
  }
  async sync(changes: any[] = [], extra: any = {}) {
    const a = await this.send(changes, extra); if (a.status !== 200) return a;
    if (a.fresh) { this.recs = {}; this.log = []; }
    this.book = a.book; this.rev = a.rev; this.log.push(...a.log);
    for (const [tb, rows] of Object.entries<any[]>(a.recs)) for (const r of rows) { this.recs[tb] ??= {}; if (r.gone) delete this.recs[tb][r.id]; else this.recs[tb][r.id] = r; }
    if (a.more) await this.sync();
    return a;
  }
  get(tb: string, id: string) { return this.recs[tb]?.[id]; }
}
const phone = new Device("phone"); const laptop = new Device("laptop");
const pay = (o: any = {}) => ({ pid: "S1", kind: "expense", cat: "misc", date: day(), amount: 500, mode: "Cash", desc: "Tea", ...o });

beforeAll(async () => {
  const t = await freshTestDb("constructflow_sync_test"); client = t.client;
  vi.stubEnv("DATABASE_URL", t.url); vi.stubEnv("AUTH_SECRET", "x".repeat(40));
  ({ POST } = await import("@/app/api/sync/route"));
  const { startSession, sessionCookie } = await import("@/lib/auth/session");
  await client.user.create({ data: { id: "u1", name: "Asha Test", phone: "9000000001", pinTemporary: false } });
  cookie = sessionCookie(await startSession("u1", new Request("http://localhost:3000/"))).split(";")[0];
});
afterAll(async () => { await client.$disconnect(); await (await import("@/lib/db")).db().$disconnect(); });

describe("a new account", () => {
  it("needs a login", async () => {
    const keep = cookie; cookie = ""; expect((await phone.send()).status).toBe(401); cookie = keep;
  });
  it("starts with the standard lists, the owner, and no sample data", async () => {
    await phone.sync(); await laptop.sync();
    expect(Object.keys(phone.recs).sort()).toEqual(["categories", "materials", "people"]);
    expect(Object.values(phone.recs.people)).toMatchObject([{ name: "Asha Test", role: "Owner" }]);
    expect([Object.keys(phone.recs.categories).length, Object.keys(phone.recs.materials).length]).toEqual([4, 10]);
  });
  it("saves a new client and site together", async () => {
    const r = await phone.sync([change([
      add("projects", "S1", { name: "Test Villa", location: "Kollam", area: 1200, client: "C1", start: day(60), expectedEnd: day(-90), status: "active", progress: 10, budget: 1000000, budgets: { materials: 600000, misc: 400000 } }),
      add("people", "C1", { name: "Client One", role: "Client", phone: "94471 23456" }),
    ])]);
    expect(r.results).toEqual([{ id: "c1", ok: true, unused: false }]);
    await laptop.sync();
    expect(laptop.get("projects", "S1")).toMatchObject({ name: "Test Villa", budget: 1000000, budgets: { materials: 600000, misc: 400000 } });
    expect((await client.site.findUnique({ where: { id: "S1" } }))!.createdById).toBe("u1");
  });
});

describe("saved once and only once", () => {
  it("keeps one copy when the answer is lost and the phone sends again", async () => {
    const c = change([add("payments", "E1", pay())]);
    await phone.send([c]); // the answer never arrives
    const again = await phone.sync([c]);
    expect(again.results[0].ok).toBe(true);
    await phone.sync([c]);
    expect([await client.payment.count(), await client.syncChange.count({ where: { id: c.id } }), phone.get("payments", "E1").amount]).toEqual([1, 1, 500]);
  });
  it("keeps one copy when the same change arrives several times at the same moment", async () => {
    const c = change([add("payments", "E2", pay({ amount: 700 }))]);
    const all = await Promise.all([phone.send([c]), phone.send([c]), laptop.send([c]), phone.send([c])]);
    expect(all.length).toBe(4); await phone.sync([c]); await laptop.sync();
    expect([await client.payment.count({ where: { id: "E2" } }), await client.activityEntry.count({ where: { recordId: "E2", action: "add" } }), laptop.get("payments", "E2").amount]).toEqual([1, 1, 700]);
  });
  it("saves a change completely or not at all, and still takes the next ones", async () => {
    const r = await phone.sync([
      change([add("payments", "X1", pay()), add("payments", "X2", pay({ amount: -5 }))]),
      change([add("payments", "X3", pay({ pid: "nowhere" }))]),
      change([add("payments", "E3", pay({ amount: 90 }))]),
    ]);
    expect(r.results.map((x: any) => x.ok)).toEqual([false, false, true]);
    expect(await client.payment.count({ where: { id: { in: ["X1", "X2", "X3"] } } })).toBe(0);
    expect(phone.get("payments", "E3").amount).toBe(90);
  });
  it("misses nothing when both devices send at the same time", async () => {
    const batch = (d: string) => Array.from({ length: 12 }, (_, i) => change([add("payments", `${d}${i}`, pay({ amount: 10 + i }))]));
    await Promise.all([phone.sync(batch("p")), laptop.sync(batch("l"))]); await Promise.all([phone.sync(), laptop.sync()]);
    const ids = (d: Device) => Object.keys(d.recs.payments).sort();
    expect(ids(phone)).toEqual(ids(laptop)); expect(ids(phone).length).toBe(27);
  });
});

describe("the same entry changed on two devices", () => {
  it("keeps the later change, whichever arrives first, and logs the other", async () => {
    const base = phone.rev; const t = Date.now();
    await laptop.sync([change([set("payments", "E1", { amount: 800 }, base)], t - 1000)]);
    const late = await phone.sync([change([set("payments", "E1", { amount: 600 }, base)], t - 5000)]); // made earlier, sent later
    expect(late.results[0]).toMatchObject({ ok: true, unused: true });
    expect(phone.get("payments", "E1").amount).toBe(800);
    expect(phone.log.filter((e) => e.rec === "E1").map((e) => [e.action, e.before, e.after])).toEqual([["edit", { amount: 500 }, { amount: 800 }], ["unused", null, { amount: 600 }]]);
    await laptop.sync([change([set("payments", "E1", { amount: 650 }, phone.rev)], t - 9000)]); // it had seen the 800, so its slow clock does not matter
    expect(laptop.get("payments", "E1").amount).toBe(650);
  });
  it("keeps both when different details of a site were changed", async () => {
    await phone.sync(); await laptop.sync(); const base = phone.rev; const t = Date.now();
    await laptop.sync([change([set("projects", "S1", { location: "Kottiyam", budget: 1100000, budgets: { materials: 1100000 } }, base)], t - 1000)]);
    await phone.sync([change([set("projects", "S1", { progress: 45, budget: 900000 }, base)], t - 4000)]); await laptop.sync();
    for (const d of [phone, laptop]) expect(d.get("projects", "S1")).toMatchObject({ location: "Kottiyam", progress: 45, budget: 1100000, budgets: { materials: 1100000 } });
  });
  it("does not bring a deleted entry back with an edit", async () => {
    const base = phone.rev; await laptop.sync([change([{ tb: "payments", id: "E3", op: "del", base }])]);
    const r = await phone.sync([change([set("payments", "E3", { amount: 95 }, base)])]);
    expect(r.results[0]).toMatchObject({ ok: true, unused: true }); expect(phone.get("payments", "E3")).toBeUndefined();
  });
});

describe("workers and daily wages", () => {
  const wages = (total: number, wids: string[]) => { const d = day().replace(/-/g, ""); const id = `DWS1${d}`; return [add("payments", id, pay({ kind: "wages", cat: "labour", amount: total })), ...wids.map((w) => add("attendance", `ATS1${w}${d}`, { pid: "S1", wid: w, date: day(), status: "present", wage: 0, amt: 0, day: id }))]; };
  const crew = (d: Device) => Object.values(d.recs.attendance ?? {}).map((a: any) => a.wid).sort();
  it("one day's wages entered on both devices end as one entry, with one device's workers", async () => {
    await phone.sync([change(["w1", "w2", "w3"].flatMap((w) => [add("workers", w, { name: w, trade: "Mason", wage: 900 }), add("assignments", `a${w}`, { wid: w, pid: "S1", from: day(9), to: null })]))]); await laptop.sync();
    const t = Date.now();
    await laptop.sync([change(wages(2000, ["w2", "w3"]), t - 1000)]);
    const r = await phone.sync([change(wages(1500, ["w1", "w2"]), t - 3000)]); await laptop.sync();
    expect(r.results[0].unused).toBe(true);
    for (const d of [phone, laptop]) { expect(Object.values(d.recs.payments).filter((p: any) => p.kind === "wages")).toMatchObject([{ amount: 2000 }]); expect(crew(d)).toEqual(["w2", "w3"]); }
  });
  it("a later entry replaces the workers too, and deleting and restoring keeps them together", async () => {
    await phone.sync([change(wages(1800, ["w1", "w3"]))]); await laptop.sync(); expect([crew(phone), crew(laptop)]).toEqual([["w1", "w3"], ["w1", "w3"]]);
    const id = wages(1, [])[0].id;
    const del = change([{ tb: "payments", id, op: "del", base: phone.rev }, ...Object.keys(phone.recs.attendance).map((a) => ({ tb: "attendance", id: a, op: "del", base: phone.rev }))]);
    await phone.sync([del]); expect([phone.get("payments", id), crew(phone)]).toEqual([undefined, []]);
    expect(phone.log.find((e) => e.change === del.id && e.rec === id)).toMatchObject({ action: "delete", by: "Asha Test", before: { amount: 1800 } });
    expect((await laptop.sync([change([{ id: del.id, op: "back" }])])).results[0].ok).toBe(true); await phone.sync();
    expect([phone.get("payments", id).amount, crew(phone)]).toEqual([1800, ["w1", "w3"]]);
    expect((await phone.sync([change([{ id: del.id, op: "back" }])])).results[0]).toMatchObject({ ok: false, error: "This entry is already back." });
  });
  it("a worker moved on both devices is on one site only", async () => {
    await phone.sync([change([add("projects", "S2", { name: "Second", location: "Kollam", client: "C1", start: day(5), status: "active", progress: 0, budget: 5 })])]);
    await laptop.sync([change([add("assignments", "m1", { wid: "w1", pid: "S2", from: day(), to: null })])]);
    await phone.sync([change([add("assignments", "m2", { wid: "w1", pid: "S2", from: day(), to: null })])]);
    expect(Object.values(phone.recs.assignments).filter((a: any) => a.wid === "w1" && !a.to)).toMatchObject([{ pid: "S2" }]);
  });
});

describe("what the server refuses", () => {
  it.each([
    ["a date in the future", pay({ date: day(-3) })], ["a date that does not exist", pay({ date: "2026-02-31" })], ["no amount", pay({ amount: 0 })], ["an amount as text", pay({ amount: "500" })], ["part of a paisa", pay({ amount: 10.123 })],
    ["an unknown kind", pay({ kind: "gift" })], ["text that is too long", pay({ desc: "x".repeat(301) })], ["a supplier payment without a fund", pay({ kind: "supplier" })], ["funds that do not add up", pay({ kind: "supplier", funding: [{ person: "owner", amount: 400 }] })],
  ])("%s", async (_name, data) => {
    const r = await phone.sync([change([add("payments", "BAD", data)])]);
    expect(r.results[0].ok).toBe(false); expect(r.results[0].error).toBeTruthy(); expect(await client.payment.count({ where: { id: "BAD" } })).toBe(0);
  });
  it("tables and fields that are not records", async () => {
    const r = await phone.sync([change([add("users", "u2", { name: "x" })]), change([add("constructor", "u2", {})]), change([add("payments", "E9", { ...pay(), createdById: "someone", deletedAt: "2026-01-01" })])]);
    expect(r.results.map((x: any) => x.ok)).toEqual([false, false, true]);
    expect(await client.payment.findUnique({ where: { id: "E9" } })).toMatchObject({ createdById: "u1", deletedAt: null });
  });
});

describe("devices that are behind", () => {
  it("a new device gets everything, also in several parts", async () => {
    await client.attendance.createMany({ data: Array.from({ length: 6500 }, (_, i) => ({ id: `old${i}`, siteId: "S1", workerId: "w2", date: new Date("2026-01-05"), rev: 1 + (i % 9) })) });
    const tablet = new Device("tablet"); const first = await tablet.sync(); expect(first.more).toBe(true);
    expect(Object.keys(tablet.recs.attendance).length).toBe(await client.attendance.count({ where: { deletedAt: null } }));
    expect(tablet.get("payments", "E1")).toEqual(phone.get("payments", "E1")); expect(tablet.get("payments", "E3")).toBeUndefined();
  });
  it("a device that was talking to another database starts again, and keeps what it still has to send", async () => {
    const d = new Device("old"); d.book = "another"; d.rev = 999999; const c = change([add("payments", "E10", pay())]);
    const a = await d.sync([c]); expect([a.fresh, a.results, !!d.get("projects", "S1")]).toEqual([true, [], true]);
    await d.sync([c]); expect(d.get("payments", "E10").amount).toBe(500);
  });
  it("a phone with a wrong clock does not date its entries wrongly", async () => {
    const wrong = Date.now() + 5 * 3600_000; await phone.sync([change([add("payments", "E11", pay())], wrong)], { now: wrong + 1000 });
    const at = (await client.payment.findUnique({ where: { id: "E11" } }))!.editedAt!.getTime(); expect(Math.abs(Date.now() - at)).toBeLessThan(10_000);
  });
});
