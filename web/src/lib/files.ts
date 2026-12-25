// The content of a photo or document, in parts. A part that arrives twice is the same part, and only complete files can be opened.
import "server-only";
import { db } from "@/lib/db";
import { rules } from "@/lib/rules";
import { storage } from "@/lib/storage";

const PART = rules.FILE_PART; const MAX_THUMB = 200 * 1024;
export type Part = number | "thumb";
type File = NonNullable<Awaited<ReturnType<typeof find>>>;

export const find = (id: string) => (/^[\w-]{1,40}$/.test(id) ? db().storedFile.findUnique({ where: { id } }) : Promise.resolve(null));
export const partsOf = (f: Pick<File, "size" | "mime">): Part[] => [...Array.from({ length: Math.ceil(f.size / PART) }, (_, i) => i), ...(f.mime === "image/jpeg" ? (["thumb"] as const) : [])];
export const key = (f: Pick<File, "id">, part: Part) => `files/${f.id}/${part}`;
export const sizeOf = (f: Pick<File, "size">, part: Part) => (part === "thumb" ? null : Math.min(PART, f.size - part * PART));

export function readPart(f: File, value: string | null): Part | null {
  const part: Part = value === "thumb" ? "thumb" : /^\d{1,3}$/.test(value ?? "") ? Number(value) : -1;
  return partsOf(f).includes(part) ? part : null;
}

// Only real JPEG photos and PDF files are kept, whatever the device says they are.
const jpeg = (d: Uint8Array) => d[0] === 0xff && d[1] === 0xd8 && d[2] === 0xff;
const pdf = (d: Uint8Array) => Buffer.from(d.subarray(0, 1024)).includes("%PDF-");
export async function savePart(f: File, part: Part, data: Uint8Array): Promise<string | null> {
  const size = sizeOf(f, part);
  if (size === null ? !data.length || data.length > MAX_THUMB : data.length !== size) return "The file did not arrive completely.";
  if ((part === "thumb" || part === 0) && !(f.mime === "image/jpeg" ? jpeg(data) : pdf(data))) return "This file is not a photo or PDF.";
  if (!f.storageKey) await storage().put(key(f, part), data); // a complete file is never written over
  return null;
}

// Says which parts are still missing. When there are none, the other devices are told that the file can be opened.
export async function finish(f: File): Promise<Part[]> {
  if (f.storageKey) return [];
  const parts = partsOf(f); const kept = await Promise.all(parts.map((p) => storage().size(key(f, p))));
  const missing = parts.filter((p, i) => kept[i] === null || (p !== "thumb" && kept[i] !== sizeOf(f, p)));
  if (!missing.length) await db().$transaction(async (tx) => {
    await tx.$executeRaw`UPDATE sync_state SET rev = rev + 1 WHERE id = 1`;
    const { rev } = (await tx.syncState.findUnique({ where: { id: 1 } }))!;
    await tx.storedFile.update({ where: { id: f.id }, data: { storageKey: `files/${f.id}`, thumbKey: parts.includes("thumb") ? key(f, "thumb") : null, rev } });
  });
  return missing;
}

export const loadPart = (f: File, part: Part) => storage().get(key(f, part));
