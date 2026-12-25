import "dotenv/config";
import { makeClient } from "@/lib/make-client";
import { loadSample } from "@/lib/sample";

const url = process.env.DATABASE_URL ?? "";
if (!/_(dev|test)(\?|$)/.test(url)) throw new Error("Sample data only goes into a database whose name ends in _dev or _test.");
const client = makeClient(url);
try {
  await loadSample(client);
  console.log("Sample data loaded.");
} finally {
  await client.$disconnect();
}
