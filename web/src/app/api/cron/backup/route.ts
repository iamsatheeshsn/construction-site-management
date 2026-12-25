// Called once a day by the hosting (see vercel.json), with the secret it was given. A server of your own uses the timer in instrumentation.ts instead.
import { createHash, timingSafeEqual } from "node:crypto";
import { publicRoute, reply } from "@/lib/api";
import { daily } from "@/lib/backup";

export const maxDuration = 300;
const hash = (s: string) => createHash("sha256").update(s).digest();

export const GET = publicRoute(async (request) => {
  const secret = process.env.CRON_SECRET ?? "";
  if (secret.length < 16 || !timingSafeEqual(hash(request.headers.get("authorization") ?? ""), hash(`Bearer ${secret}`))) return reply({ error: "Not allowed." }, 401);
  const r = await daily(); return reply({ ok: true, made: !!r && r.ok });
});
