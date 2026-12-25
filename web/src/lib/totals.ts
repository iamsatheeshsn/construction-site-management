// The server's own totals, added up by the database and not by the money rules. Reports and restored backups are checked against them.
import type { Tx } from "./sync/tables";

export const FIGURES = ["revenue", "investment", "cost", "paid", "available", "supDue", "wageDue", "advBal", "profit"] as const;
export type SiteTotals = Record<(typeof FIGURES)[number], number> & { id: string; costs: Record<string, number> };
type Range = { from?: string; to?: string };
type Sum = { site: string; k: string; n: unknown };

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export async function siteTotals(tx: Pick<Tx, "$queryRawUnsafe">, range: Range = {}): Promise<SiteTotals[]> {
  const dates = [range.from || "1900-01-01", range.to || "2999-12-31"];
  const sums = (table: string, kind: string, amount: string) =>
    tx.$queryRawUnsafe<Sum[]>(`SELECT siteId AS site, ${kind} AS k, SUM(${amount}) AS n FROM ${table} WHERE deletedAt IS NULL AND date BETWEEN ? AND ? GROUP BY siteId, ${kind}`, ...dates);
  const sites = await tx.$queryRawUnsafe<{ id: string }[]>("SELECT id FROM sites WHERE deletedAt IS NULL ORDER BY createdAt, id");
  const funds = await sums("fund_receipts", "type", "amount");
  const bought = await sums("material_receipts", "''", "amount");
  const old = await sums("attendance", "''", "wage"); // older wages, worker by worker
  const byKind = await sums("payments", "kind", "amount");
  const byCategory = await sums("payments", "IF(kind IN ('expense','wages'), categoryId, '')", "amount");
  const recovered = await sums("advance_recoveries", "''", "amount");

  return sites.map(({ id }) => {
    const get = (list: Sum[], k = "") => Number(list.find((x) => x.site === id && x.k === k)?.n ?? 0);
    const costs: Record<string, number> = {}; const add = (k: string, n: number) => { if (n) costs[k] = r2((costs[k] ?? 0) + n); };
    add("materials", get(bought)); add("labour", get(old));
    for (const x of byCategory) if (x.site === id && x.k) add(x.k, Number(x.n));
    const all = (list: Sum[]) => r2(list.filter((x) => x.site === id).reduce((s, x) => s + Number(x.n), 0));
    const revenue = get(funds, "revenue"); const investment = get(funds, "investment"); const cost = r2(Object.values(costs).reduce((s, n) => s + n, 0)); const paid = all(byKind);
    const supDue = r2(get(bought) - get(byKind, "supplier")); const wageDue = r2(get(old) - get(byKind, "salary") - get(recovered)); const advBal = r2(get(byKind, "advance") - get(recovered));
    return { id, costs, revenue, investment, cost, paid, available: r2(revenue + investment - paid), supDue, wageDue, advBal, profit: r2(revenue - (paid + supDue + wageDue - advBal)) };
  });
}
