// Where photos, documents and backups are kept: a private folder, or private S3-type storage. Never in public/.
import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { AwsClient } from "aws4fetch";

export type Storage = { put(key: string, data: Uint8Array): Promise<void>; get(key: string): Promise<Uint8Array | null>; size(key: string): Promise<number | null>; remove(key: string): Promise<void> };

const KEY = /^[\w-]+(\.[\w-]+)*(\/[\w-]+(\.[\w-]+)*)*$/;
const safe = (key: string) => { if (!KEY.test(key)) throw new Error("Not a storage key."); return key; };

function folder(root: string): Storage {
  const at = (key: string) => path.join(/*turbopackIgnore: true*/ root, ...safe(key).split("/"));
  const none = (e: unknown) => { if ((e as { code?: string }).code === "ENOENT") return null; throw e; };
  return {
    async put(key, data) { // written beside it first, so a half-written file is never taken for a complete one
      const file = at(key); const part = `${file}.${randomUUID()}`; await mkdir(path.dirname(file), { recursive: true });
      try { await writeFile(part, data); await rename(part, file); } catch (e) { await rm(part, { force: true }); throw e; }
    },
    get: (key) => readFile(at(key)).catch(none),
    size: (key) => stat(at(key)).then((s) => s.size).catch(none),
    remove: (key) => rm(at(key), { force: true }),
  };
}

function s3(e: NodeJS.ProcessEnv): Storage {
  const aws = new AwsClient({ accessKeyId: e.S3_ACCESS_KEY_ID!, secretAccessKey: e.S3_SECRET_ACCESS_KEY!, region: e.S3_REGION || "auto", service: "s3", retries: 2 });
  const url = (key: string) => `${e.S3_ENDPOINT!.replace(/\/+$/, "")}/${e.S3_BUCKET}/${safe(key)}`;
  const call = async (key: string, init: RequestInit) => {
    const r = await aws.fetch(url(key), { ...init, signal: AbortSignal.timeout(30_000) });
    if (r.status === 404 && init.method !== "PUT") return null;
    if (!r.ok) throw new Error(`File storage answered ${r.status} to ${init.method}.`);
    return r;
  };
  return {
    async put(key, data) { await call(key, { method: "PUT", body: data as BodyInit, headers: { "content-type": "application/octet-stream" } }); },
    async get(key) { const r = await call(key, { method: "GET" }); return r && new Uint8Array(await r.arrayBuffer()); },
    async size(key) { const r = await call(key, { method: "HEAD" }); return r && Number(r.headers.get("content-length")); },
    async remove(key) { await call(key, { method: "DELETE" }); },
  };
}

// name: what it is for, in the messages. dir: the folder used when there are no S3 settings.
function choose(e: NodeJS.ProcessEnv, name: string, dir: string, prefix = ""): Storage {
  const names = ["S3_ENDPOINT", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"]; const missing = names.filter((n) => !e[n]);
  if (!missing.length) return s3(e);
  if (missing.length < names.length) throw new Error(`${name} is not set up: ${missing.map((n) => prefix + n).join(", ")} missing.`);
  if (e.VERCEL) throw new Error(`${name} is not set up. This host does not keep files, so the ${prefix}S3 settings are needed.`);
  return folder(dir);
}
const here = (name: string) => path.join(/*turbopackIgnore: true*/ process.cwd(), name);

export const storage = (e: NodeJS.ProcessEnv = process.env): Storage => choose(e, "File storage", e.FILES_DIR || here("storage"));
// Backups have their own settings, so they can be kept in another place than the records and photos.
export function backupStorage(e: NodeJS.ProcessEnv = process.env): Storage {
  const own = Object.fromEntries(Object.entries(e).filter(([k]) => k.startsWith("BACKUP_S3_")).map(([k, v]) => [k.slice(7), v]));
  return choose({ ...own, VERCEL: e.VERCEL } as unknown as NodeJS.ProcessEnv, "Backup storage", e.BACKUP_DIR || here("backups"), "BACKUP_");
}
