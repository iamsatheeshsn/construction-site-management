// The sample data as the prototype prepares it when it starts.
import { SEED } from "@/lib/sample";

/* eslint-disable @typescript-eslint/no-explicit-any */
const byDate = (a: any, b: any) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
export function sampleTables() {
  const db: any = { projectBudgets: SEED.projectBudgets };
  for (const tb of ["projects", "workers", "suppliers", "people", "materialReceipts", "attendance", "payments", "adjustments", "receipts", "assignments"]) db[tb] = SEED[tb].map((r: any) => ({ ...r }));
  for (const p of db.payments) if (p.kind === "expense") delete p.funding; // paid from the common project fund, as the prototype does
  for (const tb of ["materialReceipts", "attendance", "payments", "adjustments", "receipts"]) db[tb].sort(byDate);
  return db;
}
