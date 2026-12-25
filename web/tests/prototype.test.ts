// The shared rules must give the same answers as the prototype the owner confirmed.
// The prototype's own calculation code is run here, unchanged, on its sample data.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { rules } from "@/lib/rules";
import { SEED } from "@/lib/sample";
import { sampleTables } from "./sample-tables";

/* eslint-disable @typescript-eslint/no-explicit-any */
const source = readFileSync(new URL("../../prototype/js/app.js", import.meta.url), "utf8");
const between = (a: string, b: string) => { const i = source.indexOf(a); const j = source.indexOf(b, i); if (i < 0 || j < 0) throw new Error(`Not found in the prototype: ${a}`); return source.slice(i, j); };

const names = ["costs", "cashOut", "fundsIn", "supplierStats", "receiptDues", "workerLedger", "personFunds", "wageTotals", "supplierDueForProject", "projectStats", "pnl", "portfolio", "currentSite", "crewOn", "wageDays", "wageCrew", "siteProgress"];
const db = sampleTables();
const old = new Function("SEED", "db", `
  const TODAY = SEED.DATA_DATE; const M = (k, fn) => fn(); const t = (s) => s;
  const sum = (arr, f) => arr.reduce((s, x) => s + (f ? f(x) : x), 0); const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  ${between("  const proj = (id)", "  const cat = (id)")}
  ${between("  const activeProjects", "  const firstPid")}
  ${between("  const siteProgress", "  // g: now = needs attention")}
  return { ${names.join(", ")} };`)(SEED, db) as any;
const now = rules.create(() => ({ db, categories: SEED.categories, today: SEED.DATA_DATE })) as any;

const sites = db.projects.map((p: any) => p.id); const all = [...sites, null];
const ranges = [undefined, { from: "2026-11-01", to: "2026-11-30" }, { from: "2026-01-01" }, { to: "2026-03-31" }];

describe("same answers as the confirmed prototype", () => {
  it("has sample data to compare", () => expect([sites.length, db.payments.length]).toEqual([4, 1195]));
  it("costs, cash paid and funds, for every site and period", () => {
    for (const s of all) for (const r of ranges) for (const f of ["costs", "cashOut", "fundsIn"]) expect(now[f](s, r), `${f} ${s}`).toEqual(old[f](s, r));
  });
  it("site figures and profit or loss", () => {
    for (const s of sites) {
      expect(now.projectStats(s)).toEqual(old.projectStats(s));
      const { contract, receivable, ...rest } = old.pnl(s); // no longer captured (FR-3.7)
      expect(now.pnl(s)).toEqual(rest);
      for (const f of ["wageTotals", "supplierDueForProject", "wageDays"]) expect(now[f](s), f).toEqual(old[f](s));
      expect(now.wageCrew(s, "2026-12-09")).toEqual(old.wageCrew(s, "2026-12-09"));
    }
    expect(now.portfolio()).toEqual(old.portfolio());
  });
  it("every supplier, worker and person on every site", () => {
    for (const s of all) {
      for (const x of db.suppliers) { expect(now.supplierStats(x.id, s)).toEqual(old.supplierStats(x.id, s)); expect(now.receiptDues(x.id, s)).toEqual(old.receiptDues(x.id, s)); }
      for (const x of db.workers) expect(now.workerLedger(x.id, s)).toEqual(old.workerLedger(x.id, s));
      for (const x of db.people) expect(now.personFunds(x.id, s)).toEqual(old.personFunds(x.id, s));
    }
    for (const w of db.workers) expect(now.currentSite(w.id)).toEqual(old.currentSite(w.id));
  });
});
