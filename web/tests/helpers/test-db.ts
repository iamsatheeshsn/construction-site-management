import "dotenv/config";
import { execSync } from "node:child_process";
import { makeClient } from "@/lib/make-client";

// Each test file has its own database, emptied on each run. The name must end in _test.
export async function freshTestDb(name: `${string}_test`) {
  const url = new URL(process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL ?? "mysql://root@localhost:3306/x");
  url.pathname = `/${name}`;
  execSync("npx prisma migrate deploy", { env: { ...process.env, DATABASE_URL: url.href }, stdio: "pipe" });
  const client = makeClient(url.href);
  const tables = await client.$queryRaw<{ name: string }[]>`SELECT table_name AS name FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name <> '_prisma_migrations'`;
  await client.$transaction(async (tx) => {
    await tx.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS = 0");
    for (const t of tables) await tx.$executeRawUnsafe(`DELETE FROM \`${t.name}\``);
    await tx.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS = 1");
  });
  return { client, url: url.href };
}
