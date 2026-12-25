// Every API route is made with one of these two, so the checks cannot be forgotten.
import { clearedCookie, readSession, readToken } from "./auth/session";

type Signed = Extract<Awaited<ReturnType<typeof readSession>>, { ok: true }>;
type Body = Record<string, unknown>;

export function reply(data: unknown, status = 200, cookie?: string | null) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (cookie) headers.append("Set-Cookie", cookie);
  return Response.json(data, { status, headers });
}

// A change must come from the app itself, not from another website open in the same browser.
function fromApp(request: Request, type: string) {
  if (request.method === "GET") return true;
  const origin = request.headers.get("origin");
  try {
    return !!origin && new URL(origin).host === (request.headers.get("host") ?? new URL(request.url).host) && (request.headers.get("content-type") ?? "").startsWith(type);
  } catch {
    return false;
  }
}

async function run(request: Request, handler: (body: Body) => Promise<Response>, file = false) {
  try {
    if (!fromApp(request, file ? "application/octet-stream" : "application/json")) return reply({ error: "This request was not sent by the app." }, 403);
    let body: Body = {};
    if (request.method !== "GET" && !file) {
      try {
        const parsed: unknown = await request.json();
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) body = parsed as Body;
      } catch {
        return reply({ error: "The request could not be read." }, 400);
      }
    }
    return await handler(body);
  } catch (error) {
    console.error(request.method, new URL(request.url).pathname, error);
    return reply({ error: "Something went wrong. Please try again." }, 500);
  }
}

export const publicRoute = (handler: (request: Request, body: Body) => Promise<Response>) => (request: Request) => run(request, (body) => handler(request, body));

// file: the request carries part of a photo or document instead of JSON
export const ownerRoute = (handler: (request: Request, body: Body, signed: Signed) => Promise<Response>, { file = false } = {}) => (request: Request) =>
  run(request, async (body) => {
    const signed = await readSession(request);
    // a device that must erase its records keeps its cookie, so it is told again if the answer got lost
    if (!signed.ok) return reply({ error: "Please log in.", login: true, erase: signed.erase }, 401, readToken(request) && !signed.erase ? clearedCookie() : null);
    const response = await handler(request, body, signed);
    if (signed.cookie && !response.headers.has("Set-Cookie")) response.headers.append("Set-Cookie", signed.cookie);
    return response;
  }, file);

export const text = (value: unknown, max = 200) => (typeof value === "string" ? value.trim().slice(0, max) : "");
