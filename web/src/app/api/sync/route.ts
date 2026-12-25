// The one address a device uses for its records: it sends what was entered on it, and gets back what is new.
import { ownerRoute, reply, text } from "@/lib/api";
import { lastBackup } from "@/lib/backup";
import { applyChange, prepare, readChange, type Result } from "@/lib/sync/apply";
import { pull } from "@/lib/sync/pull";

export const POST = ownerRoute(async (_request, body, { user }) => {
  const state = await prepare(user);
  const device = text(body.device, 40) || "unknown";
  const sent = Array.isArray(body.changes) ? body.changes.slice(0, 25) : [];
  const drift = Date.now() - Number(body.now); const skew = Number.isFinite(drift) && Math.abs(drift) > 60_000 ? drift : 0; // the phone's clock is wrong

  // a device that last spoke to another database first gets this one's records
  const other = !!body.book && body.book !== state.book;
  const results: Result[] = [];
  if (!other) for (const value of sent) {
    const change = readChange(value);
    const result: Result = change ? await applyChange(user, device, change, skew) : { id: String((value as { id?: unknown })?.id ?? ""), ok: false, error: "This entry is not complete." };
    results.push(result);
    if (result.later) break; // the next ones may need this one
  }
  const known = Number(body.since); const since = !other && Number.isInteger(known) && known > 0 ? known : 0;
  return reply({ book: state.book, fresh: since === 0, results, backup: await lastBackup(), ...(await pull(since)) });
});
