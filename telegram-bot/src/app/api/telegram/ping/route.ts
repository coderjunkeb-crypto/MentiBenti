import { NextResponse } from 'next/server';
import { buildBot } from '@/lib/telegram/bot';
import { loadEnv } from '@/lib/telegram/config';

/**
 * GET /api/telegram/ping
 *
 * Health endpoint called by external cron-job.org (free) every 4 minutes
 * to keep the Vercel Function warm. Without this, webhook cold starts
 * would cost 1-3 seconds on the first user message after idle periods —
 * which would exceed Telegram's webhook timeout on retry storms.
 *
 * Returns { ok, bot: 'reachable' | 'unreachable' }.
 */
export const runtime = 'nodejs';

export async function GET() {
  try {
    loadEnv(); // throws on missing env — caught below
    const bot = buildBot();
    const me = await bot.api.getMe();
    return NextResponse.json({
      ok: true,
      bot: me.username ? `@${me.username}` : 'unreachable',
      ts: Date.now(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        err: err instanceof Error ? err.message : String(err),
      },
      { status: 500 },
    );
  }
}
