import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

// Says whether the server can reach its database. Gives no details to the caller.
export async function GET() {
  try {
    await db().$queryRaw`SELECT 1`;
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Health check failed", error);
    return Response.json({ ok: false }, { status: 503 });
  }
}
