import { publicRoute, reply, text } from "@/lib/api";
import { forgetAttempts, hereLimits, phoneLimit, tooMany } from "@/lib/auth/attempts";
import { verifyPin } from "@/lib/auth/pin";
import { endSessions, readSession, sessionCookie, startSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { rules } from "@/lib/rules";

export const POST = publicRoute(async (request, body) => {
  const phone = rules.loginPhone(text(body.phone, 30));
  const pin = text(body.pin, 10);
  if (!phone) return reply({ error: "Enter a 10-digit mobile number.", field: "phone" }, 400);
  if (!/^\d{4}$/.test(pin)) return reply({ error: "Enter 4 digits.", field: "pin" }, 400);

  const here = hereLimits(phone, request);
  if (await tooMany(here)) return reply({ error: "Too many wrong tries. Try again in 15 minutes.", field: "pin" }, 429);
  if (await tooMany([phoneLimit(phone)])) return reply({ error: "Too many wrong tries. Use “Forgot PIN?” to choose a new PIN.", field: "pin" }, 429);

  const user = await db().user.findFirst({ where: { phone, deletedAt: null } });
  if (!(await verifyPin(pin, user?.pinHash)) || !user) return reply({ error: "The phone number or PIN is wrong.", field: "pin" }, 401);

  await forgetAttempts([...here, phoneLimit(phone)]);
  const current = await readSession(request); // logging in again on the same device replaces its old login
  if (current.ok) await endSessions({ userId: current.user.id, id: current.session.id });
  const token = await startSession(user.id, request);
  return reply({ name: user.name, phone: user.phone }, 200, sessionCookie(token));
});
