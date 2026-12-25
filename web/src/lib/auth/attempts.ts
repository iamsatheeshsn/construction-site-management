import { createHash } from "node:crypto";
import { db } from "@/lib/db";

const MINUTE = 60_000;
const DAY = 1440; // in minutes
export type Limit = { name: string; of: string; max: number; minutes: number };

const keyOf = (l: Limit) => createHash("sha256").update(`${l.name}\n${l.of.toLowerCase()}`).digest("hex");

export const clientAddress = (request: Request) => (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";

// Records a try, then counts. Recording first means many tries sent at the same moment cannot slip past the limit.
export async function tooMany(limits: Limit[]) {
  await db().loginAttempt.createMany({ data: limits.map((l) => ({ key: keyOf(l) })) });
  for (const l of limits) {
    const used = await db().loginAttempt.count({ where: { key: keyOf(l), at: { gt: new Date(Date.now() - l.minutes * MINUTE) } } });
    if (used > l.max) return true;
  }
  return false;
}

// Called after a right PIN. Tries older than every limit are cleared out as well.
export async function forgetAttempts(limits: Limit[]) {
  await db().loginAttempt.deleteMany({ where: { OR: [{ key: { in: limits.map(keyOf) } }, { at: { lt: new Date(Date.now() - 31 * DAY * MINUTE) } }] } });
}

// A PIN has only 10,000 possibilities, so slowing guesses down is not enough: after 10 wrong tries in a row,
// from anywhere, the number is locked until a new PIN is chosen. A right PIN starts the count again.
export const hereLimits = (phone: string, request: Request): Limit[] => [
  { name: "login-here", of: `${phone}|${clientAddress(request)}`, max: 5, minutes: 15 },
  { name: "login-address", of: clientAddress(request), max: 30, minutes: 15 },
];
export const phoneLimit = (phone: string): Limit => ({ name: "login-phone", of: phone, max: 10, minutes: 30 * DAY });

// Changing the PIN on a device that is logged in has its own count, so a stranger cannot lock the owner out of it.
export const changeLimits = (userId: string): Limit[] => [
  { name: "change-soon", of: userId, max: 5, minutes: 15 },
  { name: "change", of: userId, max: 10, minutes: 30 * DAY },
];
