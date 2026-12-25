// The PIN is kept as a plain number in the users table, by the owner's decision. Whoever can read the database can log in,
// so the database and its copies must stay private. Backups made by the app leave the PIN out.
import { timingSafeEqual } from "node:crypto";

export const samePin = (pin: string, stored: string | null | undefined) =>
  /^\d{4}$/.test(pin) && /^\d{4}$/.test(stored ?? "") && timingSafeEqual(Buffer.from(pin), Buffer.from(stored!));

// The last 4 digits of the phone number, by the owner's decision. It only opens the step where the owner chooses another PIN.
// Whoever knows the number could do that first, so the first login should follow at once.
export const temporaryPin = (phone: string) => phone.slice(-4);
