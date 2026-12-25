import { NextResponse, type NextRequest } from "next/server";
import { COOKIE } from "@/lib/auth/session-cookie";

// A second lock in front of the API: without a login cookie, only these addresses answer.
// Each route still checks the login itself (see lib/api.ts).
const OPEN = new Set(["/api/health", "/api/auth/login", "/api/auth/forgot", "/api/auth/reset", "/api/cron/backup"]);

export function proxy(request: NextRequest) {
  if (OPEN.has(request.nextUrl.pathname) || request.cookies.has(COOKIE)) return NextResponse.next();
  return NextResponse.json({ error: "Please log in.", login: true, erase: false }, { status: 401, headers: { "Cache-Control": "no-store" } });
}

export const config = { matcher: "/api/:path*" };
