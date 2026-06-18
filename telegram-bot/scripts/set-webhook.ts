/**
 * scripts/set-webhook.ts
 *
 * One-shot script to point the Telegram bot at the deployed webhook URL.
 *
 * Usage:
 *   1. Deploy the Next.js app to Vercel (or any host that supports Edge/Node).
 *   2. Set environment: TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, WEBHOOK_URL.
 *   3. Run: npx tsx scripts/set-webhook.ts
 *
 * After this, every Telegram update for your bot will be POSTed to
 * {WEBHOOK_URL}/api/telegram/webhook with the X-Telegram-Bot-Api-Secret-Token
 * header. Our route verifies that header before dispatching.
 */
import { config } from 'dotenv';
config({ path: '.env.local' });

async function main() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  let url = process.env.WEBHOOK_URL;
  if (!url && process.env.VERCEL_URL) {
    url = `https://${process.env.VERCEL_URL}/api/telegram/webhook`;
  }

  if (!token || !secret || !url) {
    console.error('Missing env vars. Need: TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, WEBHOOK_URL (or VERCEL_URL).');
    process.exit(1);
  }

  console.log(`Setting webhook to: ${url}`);
  const apiUrl = `https://api.telegram.org/bot${token}/setWebhook`;
  const res = await fetch(apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url,
      secret_token: secret,
      allowed_updates: ['message', 'callback_query', 'inline_query'],
      drop_pending_updates: false,
    }),
  });

  const data = (await res.json()) as { ok: boolean; description?: string };
  console.log(JSON.stringify(data, null, 2));
  process.exit(data.ok ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
