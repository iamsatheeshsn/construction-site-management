// The server's own totals, so the app can show that its reports are the same.
import { ownerRoute, reply } from "@/lib/api";
import { db } from "@/lib/db";
import { siteTotals } from "@/lib/totals";

export const GET = ownerRoute(async () => db().$transaction(async (tx) => {
  const state = await tx.syncState.findUnique({ where: { id: 1 } });
  return reply({ rev: state?.rev ?? 0, book: state?.book ?? "", sites: await siteTotals(tx) });
}, { isolationLevel: "RepeatableRead", timeout: 30_000 }));
