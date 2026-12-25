// Backups from the command line.
//   npm run backup                              makes one now
//   npm run backup -- list                      shows the ones that are kept
//   npm run backup -- check [name]              opens one (the newest) and checks that it is complete
//   npm run backup -- restore <name|latest|file> --into <new database> [--files <folder>]
// Restoring only works into an empty database, so nothing is ever written over. The database is made if it does not exist.
import "dotenv/config";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { list, makeBackup, readBackup, restore, unpack } from "@/lib/backup";
import { db } from "@/lib/db";
import { makeClient } from "@/lib/make-client";
import { backupStorage, storage } from "@/lib/storage";

const [action = "now", which = "latest", ...rest] = process.argv.slice(2);
const option = (name: string) => { const i = rest.indexOf(name); return i < 0 ? "" : (rest[i + 1] ?? ""); };
const when = (at: number) => new Date(at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
const newest = async () => (await list()).sort((a, b) => b.at - a.at);
async function open(name: string) {
  if (existsSync(name)) return { name, data: new Uint8Array(readFileSync(name)), sha256: undefined };
  const all = await newest(); const e = name === "latest" ? all[0] : all.find((x) => x.name === name); if (!e) throw new Error("There is no such backup. See: npm run backup -- list");
  const data = await readBackup(e.name); if (!data) throw new Error(`${e.name} is missing.`);
  return { name: e.name, data, sha256: e.sha256 };
}
try {
  if (action === "now") {
    const r = await makeBackup({ seconds: 3600 }); if (!r.ok) throw new Error("A backup is being made just now.");
    console.log(`${r.entry.name}: ${Object.values(r.entry.counts).reduce((s, n) => s + n, 0)} records, ${r.entry.files} photos and documents${r.entry.filesLost ? `, ${r.entry.filesLost} MISSING in the file storage` : ""}.`);
  } else if (action === "list") {
    for (const e of await newest()) console.log(`${e.name}  ${when(e.at)}  ${Math.ceil(e.size / 1024)} KB  ${e.files} files`);
  } else if (action === "check") {
    const b = await open(which); const { head } = await unpack(b.data, b.sha256); console.log(`${b.name} is complete: ${when(head.at)}, ${head.totals.length} sites, ${head.counts.Payment} payments.`);
  } else if (action === "restore") {
    const name = option("--into"); if (!/^\w{1,60}$/.test(name)) throw new Error("Say which new database to use: --into constructflow_restored");
    const url = new URL(process.env.DATABASE_URL ?? ""); if (url.pathname === `/${name}`) throw new Error("That is the database in use. Restore into a new one, check it, and then change DATABASE_URL.");
    const b = await open(which); await unpack(b.data, b.sha256);
    await db().$executeRawUnsafe(`CREATE DATABASE IF NOT EXISTS \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`); url.pathname = `/${name}`;
    execSync("npx prisma migrate deploy", { env: { ...process.env, DATABASE_URL: url.href }, stdio: "pipe" });
    const folder = path.resolve(option("--files") || `restored/${name}`); const client = makeClient(url.href);
    try {
      const r = await restore(client, b.data, { from: backupStorage(), to: storage({ NODE_ENV: "production", FILES_DIR: folder }), sha256: b.sha256 });
      console.log(`Restored ${b.name} (${when(r.head.at)}) into ${name}.\nRecords and totals are the same as in the backup: ${r.head.totals.length} sites, ${r.head.counts.Payment} payments.\n${r.files.done} photos and documents are in ${folder}${r.files.lost ? `; ${r.files.lost} are MISSING from the backup` : ""}.\nTo use it: set DATABASE_URL to ${name}, put the files in the file storage, and make a PIN link with: npm run owner -- link <phone number>`);
    } finally { await client.$disconnect(); }
  } else throw new Error("Use: npm run backup [-- list | check | restore <name|latest|file> --into <new database>]");
} catch (error) {
  console.error((error as Error).message); process.exitCode = 1;
} finally {
  await db().$disconnect();
}
