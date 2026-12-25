// Downloads one backup, only for the logged-in owner.
import { ownerRoute, reply } from "@/lib/api";
import { readBackup } from "@/lib/backup";

export const GET = ownerRoute(async (request) => {
  const data = await readBackup(new URL(request.url).searchParams.get("name") ?? "");
  if (!data) return reply({ error: "This backup is not on the server." }, 404);
  return new Response(data as BodyInit, { headers: { "Content-Type": "application/octet-stream", "Content-Length": String(data.length), "Content-Disposition": "attachment", "X-File-Part": "1", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin" } });
});
