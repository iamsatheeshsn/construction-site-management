// Reads the records from the database in the shape the app and the money rules use.
import type { makeClient } from "./make-client";
import { wire } from "./sync/tables";

export type Category = { id: string; en: string; ml: string; share: number; color: string; custom?: boolean };
export type Row = { id: string } & Record<string, unknown>;
export type Tables = Record<"projects" | "workers" | "suppliers" | "people" | "materialReceipts" | "attendance" | "payments" | "adjustments" | "receipts" | "assignments", Row[]> & {
  projectBudgets: Record<string, Record<string, number>>;
};
export type Book = { db: Tables; categories: Category[]; today: string };

export async function loadBook(client: ReturnType<typeof makeClient>, today: string): Promise<Book> {
  const live = { where: { deletedAt: null } };
  const byDate = [{ date: "asc" as const }, { createdAt: "asc" as const }, { id: "asc" as const }];
  const byAdded = [{ createdAt: "asc" as const }, { id: "asc" as const }];
  const ofLiveSite = { where: { deletedAt: null, site: { deletedAt: null } }, orderBy: byDate };

  // one snapshot, so a total never mixes figures from before and after a change
  const [categories, budgets, sites, people, suppliers, workers, assignments, materials, attendance, payments, recoveries, receipts] = await client.$transaction([
    client.budgetCategory.findMany({ ...live, orderBy: { position: "asc" } }),
    client.siteBudget.findMany(),
    client.site.findMany({ ...live, orderBy: byAdded }),
    client.person.findMany({ ...live, orderBy: byAdded }),
    client.supplier.findMany({ ...live, orderBy: byAdded }),
    client.worker.findMany({ ...live, orderBy: byAdded }),
    client.assignment.findMany({ ...live, orderBy: byAdded }),
    client.materialReceipt.findMany(ofLiveSite),
    client.attendance.findMany(ofLiveSite),
    client.payment.findMany({ ...ofLiveSite, include: { funding: true } }),
    client.advanceRecovery.findMany(ofLiveSite),
    client.fundReceipt.findMany(ofLiveSite),
  ], { isolationLevel: "RepeatableRead" });

  const projectBudgets: Tables["projectBudgets"] = {};
  for (const b of budgets) (projectBudgets[b.siteId] ??= {})[b.categoryId] = Number(b.amount);

  const rows = (name: string, list: unknown[]) => list.map((r) => wire(name, r)) as Row[];
  return {
    today,
    categories: rows("categories", categories) as unknown as Category[],
    db: {
      projectBudgets, projects: rows("projects", sites), people: rows("people", people), suppliers: rows("suppliers", suppliers).concat(materials.some((m) => !m.supplierId) ? [{ id: "none", name: "Supplier not specified" }] : []), // as in the app
       workers: rows("workers", workers), assignments: rows("assignments", assignments),
      materialReceipts: rows("materialReceipts", materials), attendance: rows("attendance", attendance), payments: rows("payments", payments), adjustments: rows("adjustments", recoveries), receipts: rows("receipts", receipts),
    },
  };
}
