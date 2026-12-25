// The PIN is kept as a plain number in the users table, by the owner's decision. Whoever can read the database can log in,
// so the database and its copies must stay private. Backups made by the app leave the PIN out.
import { randomInt, timingSafeEqual } from "node:crypto";
import { rules } from "@/lib/rules";

export const samePin = (pin: string, stored: string | null | undefined) =>
  /^\d{4}$/.test(pin) && /^\d{4}$/.test(stored ?? "") && timingSafeEqual(Buffer.from(pin), Buffer.from(stored!));

// Works for one login only: the app then asks for the owner's own PIN.
export function temporaryPin(phone: string) {
  let pin; do pin = String(randomInt(10_000)).padStart(4, "0"); while (rules.pinProblem(pin, phone));
  return pin;
}
