// Shared by the app, the scripts and the tests.
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "@/generated/prisma/client";

export function makeClient(databaseUrl: string) {
  const url = new URL(databaseUrl);
  const ssl = url.searchParams.get("ssl") === "true";
  const adapter = new PrismaMariaDb({
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.slice(1),
    connectionLimit: Number(process.env.DB_POOL_SIZE || 5),
    collation: "UTF8MB4_UNICODE_CI", // same as the tables
    ...(ssl ? { ssl: { rejectUnauthorized: true } } : {}),
  });
  return new PrismaClient({ adapter });
}
