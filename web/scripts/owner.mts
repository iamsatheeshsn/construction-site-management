// Creates the owner's account, or sets a new temporary PIN when it is forgotten.
//   npm run owner -- create "Full name" 9447100000
//   npm run owner -- pin 9447100000
//   npm run owner -- link 9447100000    (a link to choose a PIN, instead of a temporary PIN)
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { forgetAttempts, phoneLimit } from "@/lib/auth/attempts";
import { temporaryPin } from "@/lib/auth/pin";
import { makeResetLink } from "@/lib/auth/reset";
import { endSessions } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { rules } from "@/lib/rules";

const [action, ...rest] = process.argv.slice(2);
const show = (phone: string, pin: string) => console.log(`Phone number: ${phone}\nTemporary PIN: ${pin} (the last 4 digits of the phone number)\nLog in with it now. The app then asks for a new PIN.`);
try {
  if (action === "create" && rest.length === 2) {
    const [name, number] = rest; const phone = rules.loginPhone(number);
    if (!phone) throw new Error("That is not a 10-digit Indian mobile number.");
    if (await db().user.count({ where: { role: "owner", deletedAt: null } })) throw new Error("There is already an owner. Use: npm run owner -- pin <phone number>");
    const pin = temporaryPin(phone);
    await db().user.create({ data: { id: randomUUID(), name: name.trim(), phone, pin, pinTemporary: true } });
    show(phone, pin);
  } else if ((action === "pin" || action === "link") && rest.length === 1) {
    const user = await db().user.findFirst({ where: { phone: rules.loginPhone(rest[0]) ?? "", deletedAt: null } });
    if (!user) throw new Error("No account has this phone number.");
    if (action === "link") console.log(`Open this link within 30 minutes to choose a new PIN:\n${await makeResetLink(user.id, 30)}`);
    else {
      const pin = temporaryPin(user.phone);
      await db().user.update({ where: { id: user.id }, data: { pin, pinTemporary: true } });
      await endSessions({ userId: user.id }); await forgetAttempts([phoneLimit(user.phone)]); // every device logs in again, and a locked number is unlocked
      show(user.phone, pin);
    }
  } else {
    console.log('Use:\n  npm run owner -- create "Full name" 9447100000\n  npm run owner -- pin 9447100000\n  npm run owner -- link 9447100000');
  }
} catch (error) {
  console.error((error as Error).message); process.exitCode = 1;
} finally {
  await db().$disconnect();
}
