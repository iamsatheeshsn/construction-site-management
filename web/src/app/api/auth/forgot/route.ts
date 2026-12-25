import { after } from "next/server";
import { publicRoute, reply, text } from "@/lib/api";
import { clientAddress, tooMany } from "@/lib/auth/attempts";
import { makeResetLink } from "@/lib/auth/reset";
import { db } from "@/lib/db";
import { rules } from "@/lib/rules";
import { messagesReady, sendResetLink } from "@/lib/messages";

export const POST = publicRoute(async (request, body) => {
  const phone = rules.loginPhone(text(body.phone, 30));
  if (!phone) return reply({ error: "Enter a 10-digit mobile number.", field: "phone" }, 400);
  if (!messagesReady()) return reply({ error: "Links cannot be sent yet. Ask your administrator for one.", field: "phone" }, 503);
  if (await tooMany([{ name: "forgot-phone", of: phone, max: 3, minutes: 60 }, { name: "forgot-address", of: clientAddress(request), max: 10, minutes: 60 }])) return reply({ error: "Too many requests. Try again in an hour.", field: "phone" }, 429);

  // The answer is the same, and just as quick, whether or not the account exists.
  after(async () => {
    const user = await db().user.findFirst({ where: { phone, deletedAt: null } });
    if (user) await sendResetLink(user.phone, await makeResetLink(user.id, 30));
  });
  return reply({ ok: true });
});
