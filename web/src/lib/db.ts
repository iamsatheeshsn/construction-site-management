import "server-only";
import { makeClient } from "./make-client";

const store = globalThis as unknown as { cfDb?: ReturnType<typeof makeClient> };

// Opened on first use, so a build does not need a database.
export function db() {
  if (!store.cfDb) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    store.cfDb = makeClient(url);
  }
  return store.cfDb;
}
