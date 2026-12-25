// Fills an empty development database with everything the prototype shows: npm run db:sample
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { makeClient } from "@/lib/make-client";
import { loadSample, loadSamplePhotos, sampleOwner } from "@/lib/sample";
import { storage } from "@/lib/storage";

const url = process.env.DATABASE_URL ?? "";
if (!/_(dev|test)(\?|$)/.test(url)) throw new Error("Sample data only goes into a database whose name ends in _dev or _test.");
const client = makeClient(url);
try {
  if (await client.person.count()) throw new Error("This database already holds people. Sample data is only for an empty database.");
  await loadSample(client);
  const photos = await loadSamplePhotos(client, storage().put);
  const owner = await sampleOwner(client);
  await client.syncState.updateMany({ data: { book: randomUUID() } }); // a device that already used this database fetches everything again
  console.log(`Sample data loaded, with ${photos} photos. Log in as ${owner.name}, ${owner.phone}.${owner.pinTemporary && owner.pin ? `\nTemporary PIN: ${owner.pin}. The app then asks for a new one.` : ""}`);
} catch (error) {
  console.error((error as Error).message); process.exitCode = 1;
} finally {
  await client.$disconnect();
}
