// Every rule in section 4 of the requirements, on small figures worked out by hand.
import { describe, expect, it } from "vitest";
import type { Book, Row } from "@/lib/book";
import { rules } from "@/lib/rules";

const CATS = [
  { id: "materials", share: 0.52 }, { id: "labour", share: 0.34 }, { id: "transport", share: 0.08 }, { id: "misc", share: 0.06 },
].map((c) => ({ ...c, en: c.id, ml: c.id, color: "#000" }));

function book(tables: Record<string, Omit<Row, "id">[]>, budget = 1000): Book {
  const rows = (tb: string) => (tables[tb] ?? []).map((r, i) => ({ id: `${tb}${i}`, pid: "A", date: "2026-01-05", ...r })) as Row[];
  const names = ["workers", "materialReceipts", "attendance", "payments", "adjustments", "receipts", "assignments"];
  return {
    today: "2026-01-31", categories: CATS,
    db: { ...Object.fromEntries(names.map((n) => [n, rows(n)])), projects: [{ id: "A", budget, status: "active", progress: 40 }], suppliers: [{ id: "s1" }, { id: "s2" }], people: [{ id: "owner" }, { id: "client" }], projectBudgets: {} } as unknown as Book["db"],
  };
}
const calc = (t: Record<string, Omit<Row, "id">[]>, budget?: number) => { const b = book(t, budget); return rules.create(() => b); };

describe("one entry", () => {
  it("material amount is quantity x rate, in whole rupees", () => {
    expect(rules.materialAmount(150, 420)).toBe(63000);
    expect(rules.materialAmount(2.5, 333)).toBe(833);
  });
  it("wage for a day: full, half or nothing", () => {
    expect([rules.dayWage(1250, "present"), rules.dayWage(1250, "half"), rules.dayWage(1250, "absent")]).toEqual([1250, 625, 0]);
  });
  it("blank budget categories share the whole budget in the standard proportions", () => {
    expect(rules.splitBudget(1000000, {}, CATS)).toEqual({ materials: 520000, labour: 340000, transport: 80000, misc: 60000 });
  });
  it("blank categories share only what the filled-in ones leave", () => {
    const b = rules.splitBudget(1000000, { materials: "600000", labour: "", transport: "0", misc: "" }, CATS);
    expect(b).toEqual({ materials: 600000, labour: 340000, transport: 0, misc: 60000 });
  });
  it("shares nothing when the filled-in categories use the whole budget", () => {
    expect(rules.splitBudget(1000, { materials: "1200", labour: "" }, CATS.slice(0, 2))).toEqual({ materials: 1200, labour: 0 });
  });
  it("Whose Fund shortfall is the part above the person's balance", () => {
    expect([rules.fundShortfall(42000, 40700), rules.fundShortfall(500, 900), rules.fundShortfall(500, -200)]).toEqual([1300, 0, 500]);
  });
  it("phone numbers and GSTIN", () => {
    expect([rules.normPhone("+91 9447123456"), rules.normPhone("0474 2765432"), rules.normPhone("12345")]).toEqual(["94471 23456", "0474 2765432", null]);
    expect([rules.isGstin("32AKXPU4471K1Z6"), rules.isGstin("32AKX")]).toEqual([true, false]);
  });
});

describe("site figures", () => {
  const t = {
    receipts: [{ person: "client", amount: 5000, type: "revenue" }, { person: "owner", amount: 2000, type: "investment" }],
    materialReceipts: [{ sid: "s1", amount: 1000 }],
    attendance: [{ wid: "w1", status: "present", wage: 800 }, { wid: "w1", date: "2026-01-06", status: "half", wage: 400 }],
    payments: [
      { kind: "supplier", cat: "materials", sid: "s1", amount: 600, funding: [{ person: "owner", amount: 600 }] },
      { kind: "salary", cat: "labour", wid: "w1", amount: 700 },
      { kind: "advance", cat: "labour", wid: "w1", amount: 500 },
      { kind: "expense", cat: "transport", amount: 300 },
      { kind: "wages", cat: "labour", amount: 900 },
    ],
    adjustments: [{ wid: "w1", amount: 200 }],
  };
  const c = calc(t, 3000);
  it("total, spent and available", () => expect(c.projectStats("A")).toMatchObject({ received: 7000, paid: 3000, available: 4000 }));
  it("accrued cost by category: material received + wages earned + expenses", () => expect(c.costs("A")).toEqual({ materials: 1000, labour: 2100, transport: 300, misc: 0, total: 3400 }));
  it("budget used, and over budget", () => expect(c.projectStats("A")).toMatchObject({ used: 113, remaining: -400, over: true }));
  it("supplier outstanding", () => expect(c.supplierStats("s1", "A")).toEqual({ purchases: 1000, paid: 600, due: 400 }));
  it("worker wages due and advance balance", () => expect(c.workerLedger("w1", "A")).toEqual({ days: 1.5, earned: 1200, salary: 700, advances: 500, recovered: 200, advBal: 300, due: 300 }));
  it("a person's balance counts only money of theirs that was used", () => {
    expect(c.personFunds("owner", "A")).toEqual({ received: 2000, used: 600, balance: 1400 });
    expect(c.personFunds("owner", "A", "payments0").balance).toBe(2000);
  });
  it("final cost equals accrued cost, and loans are not income", () => expect(c.pnl("A")).toMatchObject({ finalCost: 3400, profit: 1600 }));
  it("counts only entries dated in the range", () => expect(c.costs("A", { from: "2026-01-06", to: "2026-01-31" }).total).toBe(400));
});

describe("details that are easy to get wrong", () => {
  it("a payment made with a purchase settles that purchase, others settle the oldest first", () => {
    const c = calc({
      materialReceipts: [{ sid: "s1", amount: 100 }, { sid: "s1", amount: 200 }, { sid: "s1", amount: 300 }],
      payments: [{ kind: "supplier", sid: "s1", rid: "materialReceipts2", amount: 300 }, { kind: "supplier", sid: "s1", amount: 150 }],
    });
    expect(c.receiptDues("s1", "A")).toEqual({ materialReceipts0: 0, materialReceipts1: 150, materialReceipts2: 0 });
  });
  it("a worker's part of a daily total is earned and paid together and not counted twice", () => {
    const c = calc({ payments: [{ kind: "wages", cat: "labour", amount: 2000 }], attendance: [{ wid: "w1", status: "present", wage: 0, amt: 1100, day: "payments0" }] });
    expect(c.workerLedger("w1", "A")).toMatchObject({ earned: 1100, salary: 1100, due: 0 });
    expect(c.costs("A").labour).toBe(2000);
  });
  it("paise never drift", () => {
    const c = calc({ payments: Array.from({ length: 1000 }, () => ({ kind: "expense", cat: "misc", amount: 0.1 })), receipts: [{ person: "client", type: "revenue", amount: 100.3 }] });
    expect(c.projectStats("A")).toMatchObject({ paid: 100, cost: 100, available: 0.3 });
  });
  it("opening figures for a site that was already running fit the same rules", () => {
    const c = calc({
      receipts: [{ person: "client", type: "revenue", amount: 9000, opening: true }],
      payments: [{ kind: "expense", cat: "materials", amount: 4000, opening: true }, { kind: "expense", cat: "labour", amount: 2000, opening: true }, { kind: "advance", cat: "labour", wid: "w1", amount: 500, opening: true }],
      materialReceipts: [{ sid: "s1", amount: 700, opening: true }],
    }, 20000);
    expect(c.projectStats("A")).toMatchObject({ cost: 6700, paid: 6500, available: 2500, supDue: 700, advBal: 500 });
    expect(c.pnl("A")).toMatchObject({ finalCost: 6700, profit: 2300 });
  });
});
