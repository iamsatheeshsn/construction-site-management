import "server-only";

// How links are sent (SMS, WhatsApp or email) is chosen together with the hosting.
// Until then, links are only shown in the terminal during development.
export const messagesReady = () => process.env.NODE_ENV !== "production";

export async function sendResetLink(phone: string, link: string) {
  if (!messagesReady()) throw new Error("No message service is set up");
  console.log(`\nNew PIN link for ${phone} (works once, for 30 minutes):\n${link}\n`);
}
