import { NextRequest } from 'next/server';
import { runWebhook } from '@/lib/telegram/webhook-runner';
import { loadEnv } from '@/lib/telegram/config';

/**
 * POST /api/telegram/webhook
 *
 * Edge-compatible entry. Verifies the X-Telegram-Bot-Api-Secret-Token
 * header against TELEGRAM_WEBHOOK_SECRET, then dispatches the update to
 * the grammY bot.
 *
 * IMPORTANT: secret_token is set once via scripts/set-webhook.ts. If you
 * rotate it on Telegram's side, you MUST update TELEGRAM_WEBHOOK_SECRET
 * in env and re-run scripts/set-webhook.ts.
 */
export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const env = loadEnv();
  const secret = req.headers.get('x-telegram-bot-api-secret-token');
  if (!secret || secret !== env.TELEGRAM_WEBHOOK_SECRET) {
    // eslint-disable-next-line no-console
    console.error(
      JSON.stringify({
        level: 'warn',
        msg: 'webhook secret mismatch',
        ip: req.headers.get('x-forwarded-for') ?? 'unknown',
        ua: req.headers.get('user-agent') ?? 'unknown',
      }),
    );
    return new Response('unauthorized', { status: 401 });
  }

  const start = Date.now();
  let updateId: number | undefined;
  try {
    const update = await req.json();
    updateId = update?.update_id;
    await runWebhook(update);
    return new Response('ok', { status: 200 });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error(
      JSON.stringify({
        level: 'error',
        msg: 'webhook handler error',
        update_id: updateId,
        elapsed_ms: Date.now() - start,
        err: err instanceof Error ? err.message : String(err),
        stack: err instanceof Error ? err.stack : undefined,
      }),
    );
    return new Response('error', { status: 500 });
  }
}

export async function GET() {
  return new Response(
    JSON.stringify({ ok: true, route: 'telegram/webhook', method: 'POST only' }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
}
