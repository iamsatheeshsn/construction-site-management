import { ownerRoute, reply, text } from "@/lib/api";
import { changeLimits, forgetAttempts, phoneLimit, tooMany } from "@/lib/auth/attempts";
import { hashPin, verifyPin } from "@/lib/auth/pin";
import { endSessions } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { rules } from "@/lib/rules";

export const POST = ownerRoute(async (_request, body, { user, session }) => {
  const limits = changeLimits(user.id);
  if (await tooMany(limits)) return reply({ error: "Too many wrong tries. Try again later.", field: "current" }, 429);
  if (!(await verifyPin(text(body.current, 10), user.pinHash))) return reply({ error: "The current PIN is wrong.", field: "current" }, 400);
  await forgetAttempts([...limits, phoneLimit(user.phone)]);

  const next = text(body.next, 10);
  const problem = rules.pinProblem(next, user.phone);
  if (problem) return reply({ error: problem, field: "next" }, 400);
  await db().user.update({ where: { id: user.id }, data: { pinHash: await hashPin(next) } });
  await endSessions({ userId: user.id, id: { not: session.id } }); // other devices must log in again
  return reply({ ok: true });
});
