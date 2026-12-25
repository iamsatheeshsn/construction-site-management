// Creates the owner's account, or makes a new PIN link when it cannot be sent.
//   npm run owner -- create "Full name" 9447100000
//   npm run owner -- link 9447100000
// Prints a link that works once. The PIN is typed in the app, never here.
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { makeResetLink } from "@/lib/auth/reset";
import { db } from "@/lib/db";
import { rules } from "@/lib/rules";

const [action, ...rest] = process.argv.slice(2);
try {
  if (action === "create" && rest.length === 2) {
    const [name, number] = rest; const phone = rules.loginPhone(number);
    if (!phone) throw new Error("That is not a 10-digit Indian mobile number.");
    if (await db().user.count({ where: { role: "owner", deletedAt: null } })) throw new Error("There is already an owner. Use: npm run owner -- link <phone number>");
    const user = await db().user.create({ data: { id: randomUUID(), name: name.trim(), phone } });
    console.log(`Owner created. Open this link within 24 hours to choose the PIN:\n${await makeResetLink(user.id, 1440)}`);
  } else if (action === "link" && rest.length === 1) {
    const user = await db().user.findFirst({ where: { phone: rules.loginPhone(rest[0]) ?? "", deletedAt: null } });
    if (!user) throw new Error("No account has this phone number.");
    console.log(`Open this link within 30 minutes to choose a new PIN:\n${await makeResetLink(user.id, 30)}`);
  } else {
    console.log('Use:\n  npm run owner -- create "Full name" 9447100000\n  npm run owner -- link 9447100000');
  }
} catch (error) {
  console.error((error as Error).message); process.exitCode = 1;
} finally {
  await db().$disconnect();
}
