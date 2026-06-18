import { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { loadEnv } from '@/lib/telegram/config';
import { buildBot } from '@/lib/telegram/bot';
import { sendWithRetry } from '@/lib/telegram/utils/retry';

export const runtime = 'nodejs';
export const maxDuration = 60;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const STAGGER_MS = 50;

/**
 * POST /api/cron/daily-digest
 *
 * Called by Vercel Cron daily at 13:00 UTC (= 18:00 Asia/Almaty). For every
 * active user that has at least one saved opportunity due in the next
 * 14 days, sends a single HTML digest listing them sorted by urgency.
 *
 * Quiet users (no upcoming deadlines) get nothing. This keeps the bot
 * from becoming noise.
 */
export async function POST(req: NextRequest) {
  const env = loadEnv();
  if (req.headers.get('x-cron-secret') !== env.CRON_SECRET) {
    return new Response('unauthorized', { status: 401 });
  }

  const supabase = createClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false } },
  );

  const now = new Date();
  const horizon = new Date(now.getTime() + 14 * 86_400_000).toISOString();

  const { data: users, error } = await supabase
    .from('telegram_users')
    .select('chat_id, locale, saved_opportunities:opportunities!inner (slug, title, deadline, format)')
    .eq('is_active', true)
    .lte('opportunities.deadline', horizon)
    .gte('opportunities.deadline', now.toISOString())
    .order('opportunities.deadline', { ascending: true });

  if (error) {
    console.error(JSON.stringify({ level: 'error', msg: 'digest fetch', err: error.message }));
    return new Response('error', { status: 500 });
  }

  if (!users || users.length === 0) {
    return Response.json({ sent: 0 });
  }

  const bot = buildBot();
  let sent = 0;
  for (const u of users) {
    type Row = {
      chat_id: number;
      locale: string;
      saved_opportunities: Array<{
        slug: string;
        title: string;
        deadline: string;
        format: string;
      }>;
    };
    const row = u as unknown as Row;
    if (!row.saved_opportunities || row.saved_opportunities.length === 0) continue;
    const lines = ['<b>Your deadlines this week</b>', ''];
    for (const o of row.saved_opportunities) {
      const days = Math.max(
        0,
        Math.round((new Date(o.deadline).getTime() - now.getTime()) / 86_400_000),
      );
      lines.push(`\u2022 <b>${escapeHtml(o.title)}</b> \u2014 ${days}d`);
    }
    lines.push('', 'Use /deadlines to act on any of these.');
    const text = lines.join('\n');
    try {
      await sendWithRetry(() =>
        bot.api.sendMessage(row.chat_id, text, { parse_mode: 'HTML' }),
      );
      sent++;
    } catch {
      // logged inside retry
    }
    await sleep(STAGGER_MS);
  }

  return Response.json({ sent, total_users: users.length });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
