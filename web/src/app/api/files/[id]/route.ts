// Photos and documents. There is no public link: every part of every file needs the owner's login.
import { ownerRoute, reply } from "@/lib/api";
import { find, finish, loadPart, readPart, savePart } from "@/lib/files";
import { rules } from "@/lib/rules";

const target = (request: Request) => { const url = new URL(request.url); return { id: url.pathname.split("/").pop() ?? "", part: url.searchParams.get("part") }; };
const GONE = "This file is not on the server.";

export const GET = ownerRoute(async (request) => {
  const { id, part } = target(request); const file = await find(id);
  const p = file && !file.deletedAt && file.storageKey ? readPart(file, part) : null; const data = p === null ? null : await loadPart(file!, p);
  if (!data) return reply({ error: GONE }, 404);
  return new Response(data as BodyInit, { headers: {
    "Content-Type": "application/octet-stream", "Content-Length": String(data.length), "Content-Disposition": "attachment", "X-File-Part": "1",
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin",
  } });
});

// one part of the file
export const PUT = ownerRoute(async (request) => {
  const length = Number(request.headers.get("content-length"));
  if (!(length > 0) || length > rules.FILE_PART) return reply({ error: "This file is too large." }, 413);
  const { id, part } = target(request); const file = await find(id); if (!file) return reply({ error: GONE }, 404);
  const p = readPart(file, part); if (p === null) return reply({ error: "The file did not arrive completely." }, 400);
  const wrong = await savePart(file, p, new Uint8Array(await request.arrayBuffer()));
  return wrong ? reply({ error: wrong }, 400) : reply({ saved: true });
}, { file: true });

// asks which parts are still missing; with none, the file is complete
export const POST = ownerRoute(async (request) => {
  const file = await find(target(request).id); if (!file) return reply({ error: GONE }, 404);
  return reply({ missing: await finish(file) });
});
