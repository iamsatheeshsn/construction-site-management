// On a server that keeps running, the daily backup is started from here. Vercel calls /api/cron/backup instead.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.VERCEL || process.env.BACKUP_TIMER === "off") return;
  const { daily } = await import("./lib/backup");
  const check = () => daily().then((r) => { if (r?.ok) console.log("Backup made:", r.entry.name); }, (error) => console.error("Backup failed", error));
  const timers = globalThis as unknown as { cfTimer?: NodeJS.Timeout };
  clearInterval(timers.cfTimer); timers.cfTimer = setInterval(check, 30 * 60_000); timers.cfTimer.unref();
  setTimeout(check, 20_000).unref();
}
