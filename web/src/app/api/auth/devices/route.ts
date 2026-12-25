import { ownerRoute, reply, text } from "@/lib/api";
import { endSessions } from "@/lib/auth/session";
import { db } from "@/lib/db";

export const GET = ownerRoute(async (_request, _body, { user, session }) => {
  const list = await db().session.findMany({ where: { userId: user.id, endedAt: null, expiresAt: { gt: new Date() } }, orderBy: { lastSeenAt: "desc" } });
  return reply({ devices: list.map((s) => ({ id: s.id, name: s.device, since: s.createdAt, seen: s.lastSeenAt, current: s.id === session.id })) });
});

// Logs out another device, for example a lost phone. It erases its records the next time it is online.
export const POST = ownerRoute(async (_request, body, { user, session }) => {
  const id = text(body.id, 40);
  if (!id || id === session.id) return reply({ error: "Choose another device." }, 400);
  const ended = await endSessions({ userId: user.id, id }, true);
  return ended.count ? reply({ ok: true }) : reply({ error: "This device is already logged out." }, 404);
});
