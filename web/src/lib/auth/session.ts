import { createHash, randomBytes, randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { COOKIE } from "./session-cookie";

const DAY = 86_400_000;
export const SESSION_DAYS = 60; // counted from the last use

export const newToken = () => randomBytes(32).toString("base64url");
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

const cookie = (value: string, seconds: number) => `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${seconds}`;
export const sessionCookie = (token: string) => cookie(token, (SESSION_DAYS * DAY) / 1000);
export const clearedCookie = () => cookie("", 0);

export function readToken(request: Request) {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const at = part.indexOf("=");
    if (part.slice(0, at).trim() === COOKIE) return part.slice(at + 1).trim() || null;
  }
  return null;
}

function deviceName(userAgent: string) {
  const system = /iPhone/.test(userAgent) ? "iPhone" : /iPad/.test(userAgent) ? "iPad" : /Android/.test(userAgent) ? "Android" : /Windows/.test(userAgent) ? "Windows" : /Mac OS X/.test(userAgent) ? "Mac" : /Linux/.test(userAgent) ? "Linux" : "";
  const browser = /Edg/.test(userAgent) ? "Edge" : /SamsungBrowser/.test(userAgent) ? "Samsung Internet" : /Firefox|FxiOS/.test(userAgent) ? "Firefox" : /Chrome|CriOS/.test(userAgent) ? "Chrome" : /Safari/.test(userAgent) ? "Safari" : "";
  return browser && system ? `${browser} on ${system}` : browser || system || "Unknown device";
}

export async function startSession(userId: string, request: Request) {
  const token = newToken();
  await db().session.create({
    data: { id: randomUUID(), userId, tokenHash: hashToken(token), device: deviceName(request.headers.get("user-agent") ?? ""), expiresAt: new Date(Date.now() + SESSION_DAYS * DAY) },
  });
  return token;
}

export async function readSession(request: Request) {
  const token = readToken(request);
  if (!token) return { ok: false as const, erase: false };
  const session = await db().session.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } });
  const now = new Date();
  if (!session || session.endedAt || session.expiresAt <= now || session.user.deletedAt || session.user.pinTemporary) return { ok: false as const, erase: session?.erase ?? false };

  const renew = now.getTime() - session.lastSeenAt.getTime() > DAY;
  if (renew) await db().session.updateMany({ where: { id: session.id, endedAt: null }, data: { lastSeenAt: now, expiresAt: new Date(now.getTime() + SESSION_DAYS * DAY) } });
  return { ok: true as const, session, user: session.user, cookie: renew ? sessionCookie(token) : null };
}

// erase: the device also removes the records it holds, the next time it is online
export const endSessions = (where: { userId: string; id?: string | { not: string } }, erase = false) =>
  db().session.updateMany({ where: { ...where, endedAt: null }, data: { endedAt: new Date(), erase } });
