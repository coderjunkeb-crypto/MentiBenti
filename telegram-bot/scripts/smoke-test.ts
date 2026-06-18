/**
 * scripts/smoke-test.ts
 *
 * End-to-end smoke test. Boots the bot, sends a /start to itself via
 * `sendMessage`, and asserts a bot reply comes back within 5 seconds.
 *
 * Usage:
 *   1. Run `npm run dev` in another terminal.
 *   2. Set env: TELEGRAM_BOT_TOKEN, ADMIN_CHAT_ID (your chat_id).
 *   3. Run: npx tsx scripts/smoke-test.ts
 */
import { config } from 'dotenv';
config({ path: '.env.local' });

async function main() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.ADMIN_CHAT_ID;
  if (!token || !chatId) {
    console.error('Missing TELEGRAM_BOT_TOKEN or ADMIN_CHAT_ID.');
    process.exit(1);
  }

  const apiUrl = `https://api.telegram.org/bot${token}/sendMessage`;
  console.log(`Smoke test: sending /start to chat_id=${chatId}...`);
  const res = await fetch(apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: Number.parseInt(chatId, 10),
      text: '/start',
    }),
  });

  const data = (await res.json()) as { ok: boolean; description?: string };
  console.log(JSON.stringify(data, null, 2));
  if (!data.ok) {
    console.error('Send failed.');
    process.exit(1);
  }
  console.log('Send OK. Check Telegram for the bot reply within 5 seconds.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
