// Saves the sample data in MySQL, reads it back, and checks that every figure is still the same.
// Uses its own database (constructflow_test), which is emptied on each run.
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadBook, type Book } from "@/lib/book";
import { rules } from "@/lib/rules";
import { loadSample, loadSamplePhotos, PHOTOS, sampleOwner, SEED } from "@/lib/sample";
import { freshTestDb } from "./helpers/test-db";
import { sampleTables } from "./sample-tables";

let client: Awaited<ReturnType<typeof freshTestDb>>["client"];
let book: Book;

beforeAll(async () => {
  ({ client } = await freshTestDb("constructflow_test"));
  await loadSample(client);
  book = await loadBook(client, SEED.DATA_DATE);
});
afterAll(() => client.$disconnect());

describe("records kept in MySQL", () => {
  it("gives the same figures after saving and reading back", () => {
    const sample = { db: sampleTables(), categories: SEED.categories, today: SEED.DATA_DATE } as Book;
    const saved = rules.create(() => book); const before = rules.create(() => sample);
    const noSite = ({ p, ...rest }: Record<string, unknown>) => rest;
    for (const { id: s } of sample.db.projects) {
      expect(noSite(saved.projectStats(s))).toEqual(noSite(before.projectStats(s)));
      expect(noSite(saved.pnl(s))).toEqual(noSite(before.pnl(s)));
      for (const x of sample.db.suppliers) expect(saved.receiptDues(x.id, s)).toEqual(before.receiptDues(x.id, s));
      for (const x of sample.db.workers) expect(saved.workerLedger(x.id, s)).toEqual(before.workerLedger(x.id, s));
      for (const x of sample.db.people) expect(saved.personFunds(x.id, s)).toEqual(before.personFunds(x.id, s));
    }
  });
  it("keeps every record, its date and Malayalam text", () => {
    for (const tb of ["projects", "payments", "attendance", "materialReceipts", "receipts", "adjustments", "assignments"] as const) expect(book.db[tb].map((r) => [r.id, r.date]).sort()).toEqual(SEED[tb].map((r: { id: string; date?: string }) => [r.id, r.date]).sort());
    expect(book.categories[0].ml).toBe("സാമഗ്രികൾ");
  });
  it("keeps paise exactly, and leaves out deleted entries without erasing them", async () => {
    const before = rules.create(() => book).projectStats("P1").paid;
    await client.payment.create({ data: { id: "t1", siteId: "P1", kind: "expense", categoryId: "misc", date: new Date("2026-12-10"), amount: "123456789.37", mode: "Cash" } });
    const one = await loadBook(client, SEED.DATA_DATE);
    expect(rules.create(() => one).projectStats("P1").paid).toBe(rules.r2(before + 123456789.37));
    await client.payment.update({ where: { id: "t1" }, data: { deletedAt: new Date() } });
    const two = await loadBook(client, SEED.DATA_DATE);
    expect(rules.create(() => two).projectStats("P1").paid).toBe(before);
    expect(await client.payment.count({ where: { id: "t1" } })).toBe(1);
  });
  it("refuses a record for a site that does not exist", async () => {
    await expect(client.fundReceipt.create({ data: { id: "t2", siteId: "nope", personId: "p1", date: new Date("2026-12-10"), amount: 1, type: "revenue", mode: "Cash" } })).rejects.toThrow();
  });
  it("will not put sample data into a database that is in use", async () => {
    await expect(loadSample(client)).rejects.toThrow(/already holds sites/);
  });
  it("adds the prototype's gallery photos and its owner", async () => {
    const app = readFileSync(new URL("../../prototype/js/app.js", import.meta.url), "utf8"); const list = /const SAMPLE_PHOTOS = (\{[\s\S]*?\n {2}\});/.exec(app)![1];
    expect(PHOTOS).toEqual(new Function(`return ${list}`)());
    const kept = new Map<string, Uint8Array>();
    expect(await loadSamplePhotos(client, async (k, data) => { kept.set(k, data); })).toBe(33); expect(kept.size).toBe(66);
    for (const f of await client.storedFile.findMany()) { const data = kept.get(`${f.storageKey}/0`)!; expect([data.length, data[0], f.width! > 200, f.height! > 200]).toEqual([f.size, 0xff, true, true]); }
    const owner = await sampleOwner(client); expect([owner.name, owner.phone, owner.pinTemporary]).toEqual(["Shijesh", "9447021583", true]); expect(owner.pin).toMatch(/^\d{4}$/);
    expect((await sampleOwner(client)).id).toBe(owner.id); // never a second owner
  });
});
