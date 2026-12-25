import { ownerRoute, reply } from "@/lib/api";
import { clearedCookie, endSessions } from "@/lib/auth/session";

export const POST = ownerRoute(async (_request, _body, { user, session }) => {
  await endSessions({ userId: user.id, id: session.id });
  return reply({ ok: true }, 200, clearedCookie());
});
