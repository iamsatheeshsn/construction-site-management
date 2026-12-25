import { ownerRoute, reply } from "@/lib/api";
import { list, makeBackup } from "@/lib/backup";

export const maxDuration = 300;

// The backups that are kept, newest first.
export const GET = ownerRoute(async () => {
  try {
    return reply({ backups: (await list()).sort((a, b) => b.at - a.at).map(({ name, at, size, files, filesLeft, filesLost, counts }) => ({ name, at, size, files, filesLeft, filesLost, records: Object.values(counts).reduce((s, n) => s + n, 0) })) });
  } catch (error) {
    console.error("Backup list", error); return reply({ error: "The backups cannot be reached. Please tell the person who looks after the server." }, 503);
  }
});

// Makes one now. The daily backup copies the photos that do not fit in the time a phone waits.
export const POST = ownerRoute(async () => {
  try {
    const r = await makeBackup({ seconds: 20 });
    return r.ok ? reply({ made: r.entry.at }) : reply({ error: "A backup is being made just now." }, 409);
  } catch (error) {
    console.error("Backup failed", error); return reply({ error: "The backup could not be made. Please tell the person who looks after the server." }, 503);
  }
});
