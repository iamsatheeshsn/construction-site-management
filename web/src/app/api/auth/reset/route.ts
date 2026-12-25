import { publicRoute, reply, text } from "@/lib/api";
import { clientAddress, tooMany } from "@/lib/auth/attempts";
import { findReset, useReset } from "@/lib/auth/reset";
import { rules } from "@/lib/rules";

const OLD_LINK = "This link has expired or was already used. Ask for a new one.";

export const POST = publicRoute(async (request, body) => {
  if (await tooMany([{ name: "reset-address", of: clientAddress(request), max: 20, minutes: 60 }])) return reply({ error: "Too many attempts. Try again in an hour.", field: "pin" }, 429);
  const pin = text(body.pin, 10);
  const reset = await findReset(text(body.token));
  if (!reset) return reply({ error: OLD_LINK, field: "pin" }, 400);
  const problem = rules.pinProblem(pin, reset.user.phone);
  if (problem) return reply({ error: problem, field: "pin" }, 400);
  return (await useReset(reset.id, reset.userId, pin)) ? reply({ ok: true }) : reply({ error: OLD_LINK, field: "pin" }, 400);
});
