// What a device does not have yet: every record and log entry changed after the number it last saw.
import "server-only";
import { db } from "@/lib/db";
import { INCLUDE, TABLES, table, wire, type Wire } from "./tables";

const PAGE = 3000; // records in one answer

export async function pull(since: number) {
  return db().$transaction(async (tx) => {
    const { rev: last } = (await tx.syncState.findUnique({ where: { id: 1 } }))!;
    const names = Object.keys(TABLES);
    const counts = await tx.$queryRawUnsafe<{ rev: number; n: bigint }[]>(
      `SELECT rev, SUM(n) AS n FROM (${names.map((t) => `SELECT rev, COUNT(*) AS n FROM ${TABLES[t].sql} WHERE rev > ? GROUP BY rev`).join(" UNION ALL ")} UNION ALL SELECT rev, COUNT(*) AS n FROM activity WHERE rev > ? AND action <> 'add' GROUP BY rev) x GROUP BY rev ORDER BY rev`,
      ...names.map(() => since), since,
    );
    let total = 0; let upTo = last; let more = false;
    for (const [i, c] of counts.entries()) { total += Number(c.n); if (total >= PAGE && i < counts.length - 1) { upTo = Number(c.rev); more = true; break; } }

    const range = { rev: { gt: since, lte: upTo } }; const recs: Record<string, Wire[]> = {};
    if (counts.length) for (const t of names) {
      const rows = await table(tx, t).findMany({ where: range, include: INCLUDE[t], orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
      if (rows.length) recs[t] = rows.map((r: Wire) => (r.deletedAt ? { id: r.id, gone: true, rev: r.rev } : wire(t, r)));
    }
    const log = counts.length ? await tx.activityEntry.findMany({ where: { ...range, action: { not: "add" } }, orderBy: [{ rev: "asc" }, { at: "asc" }], include: { user: { select: { name: true } } } }) : [];
    return {
      rev: upTo, more, recs,
      log: log.map((e) => ({ id: e.id, at: e.at.getTime(), action: e.action, tb: e.record, rec: e.recordId, label: e.summary, change: e.changeId, before: e.before, after: e.after, by: e.user?.name ?? "" })),
    };
  }, { isolationLevel: "RepeatableRead", timeout: 30_000, maxWait: 15_000 });
}
