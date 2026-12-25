import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { forgetAttempts, phoneLimit } from "./attempts";
import { hashPin } from "./pin";
import { endSessions, hashToken, newToken } from "./session";

export function appUrl() {
  const url = process.env.APP_URL;
  if (!url) throw new Error("APP_URL is not set");
  return url.replace(/\/$/, "");
}

// The link works once. The key sits after the #, so it is never sent to a server or written in its logs.
export async function makeResetLink(userId: string, minutes: number) {
  const token = newToken();
  await db().pinReset.create({ data: { id: randomUUID(), userId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + minutes * 60_000) } });
  return `${appUrl()}/#/reset?token=${token}`;
}

export async function findReset(token: string) {
  const reset = await db().pinReset.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } });
  return reset && !reset.usedAt && reset.expiresAt > new Date() && !reset.user.deletedAt ? reset : null;
}

export async function useReset(id: string, userId: string, pin: string) {
  const claimed = await db().pinReset.updateMany({ where: { id, usedAt: null }, data: { usedAt: new Date() } });
  if (!claimed.count) return false;
  const user = await db().user.update({ where: { id: userId }, data: { pinHash: await hashPin(pin) } });
  await forgetAttempts([phoneLimit(user.phone)]); // unlocks the number
  await db().pinReset.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } }); // older links stop working
  await endSessions({ userId });
  return true;
}
