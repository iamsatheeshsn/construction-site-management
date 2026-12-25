import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

// scrypt settings recommended by OWASP: about 32 MB of memory for each check.
const COST = { N: 2 ** 15, r: 8, p: 3 };

// There are only 10,000 PINs, so a stolen copy of the database could be tried out quickly.
// Mixing in a key that is kept outside the database prevents that.
function withKey(pin: string) {
  const key = process.env.AUTH_SECRET ?? "";
  if (key.length < 32) throw new Error("AUTH_SECRET is not set, or is shorter than 32 characters");
  return createHmac("sha256", key).update(pin).digest();
}

function derive(pin: string, salt: Buffer, cost: typeof COST) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(withKey(pin), salt, 32, { ...cost, maxmem: 256 * cost.N * cost.r }, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

export async function hashPin(pin: string, cost = COST) {
  const salt = randomBytes(16);
  const key = await derive(pin, salt, cost);
  return ["scrypt", cost.N, cost.r, cost.p, salt.toString("base64"), key.toString("base64")].join("$");
}

let decoy: Promise<string> | undefined;

// Takes the same time when there is no such account, so a caller cannot tell which numbers have one.
export async function verifyPin(pin: string, stored: string | null | undefined) {
  const hash = stored ?? (await (decoy ??= hashPin("none")));
  const [, N, r, p, salt, key] = hash.split("$");
  const actual = await derive(pin, Buffer.from(salt, "base64"), { N: +N, r: +r, p: +p });
  return timingSafeEqual(actual, Buffer.from(key, "base64")) && !!stored;
}
