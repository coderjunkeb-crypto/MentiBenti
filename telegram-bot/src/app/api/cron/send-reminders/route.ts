import { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { loadEnv } from '@/lib/telegram/config';
import { buildBot } from '@/lib/telegram/bot';
import { sendWithRetry } from '@/lib/telegram/utils/retry';
import { escapeHtml } from '@/lib/telegram/format/messages';

export const runtime = 'nodejs';
export const maxDuration = 60;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const STAGGER_MS = 50; // 50ms = 20 msg/s, safely under Telegram's 30 msg/s global cap.
const BATCH_LIMIT = 50;

/**
 * POST /api/cron/send-reminders
 *
 * Called by Supabase pg_cron every 5 minutes. Fetches bot_reminders
 * where remind_at <= now AND sent_at IS NULL, then sends each as an
 * HTML message with a 50ms stagger. Marks each row sent_at on success.
 *
 * On 403 (user blocked bot), marks telegram_users.is_active = false so
 * we don't keep retrying a dead channel.
 *
 * Security: requires X-Cron-Secret header matching env.CRON_SECRET.
 */
export async function POST(req: NextRequest) {
  const env = loadEnv();
  const provided = req.headers.get('x-cron-secret');
  if (!provided || provided !== env.CRON_SECRET) {
    return new Response('unauthorized', { status: 401 });
  }

  const supabase = createClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false } },
  );

  // Fetch the next batch of due reminders, joined with user + opportunity.
  const { data: reminders, error } = await supabase
    .from('bot_reminders')
    .select(
      `
      id,
      reminder_type,
      retry_count,
      telegram_users!inner (chat_id, is_active, locale),
      opportunities!inner (
        slug,
        title,
        description,
        deadline,
        format,
        grade_min,
        grade_max
      )
    `,
    )
    .lte('remind_at', new Date().toISOString())
    .is('sent_at', null)
    .order('remind_at', { ascending: true })
    .limit(BATCH_LIMIT);

  if (error) {
    console.error(
      JSON.stringify({ level: 'error', msg: 'fetch reminders', err: error.message }),
    );
    return new Response('error', { status: 500 });
  }

  if (!reminders || reminders.length === 0) {
    return Response.json({ sent: 0, failed: 0, total: 0 });
  }

  const bot = buildBot();
  let sent = 0;
  let failed = 0;
  let markedInactive = 0;

  for (const r of reminders) {
    type Row = {
      id: string;
      reminder_type: string;
      retry_count: number;
      telegram_users: { chat_id: number; is_active: boolean; locale: string };
      opportunities: {
        slug: string;
        title: string;
        description: string;
        deadline: string;
        format: string;
        grade_min: number;
        grade_max: number;
      };
    };
    const row = r as unknown as Row;
    if (!row.telegram_users?.is_active) continue;

    const daysLeft = Math.max(
      0,
      Math.round(
        (new Date(row.opportunities.deadline).getTime() - Date.now()) / 86_400_000,
      ),
    );
    const text = formatReminder(row.reminder_type, row.opportunities, daysLeft);

    try {
      await sendWithRetry(
        () =>
          bot.api.sendMessage(row.telegram_users.chat_id, text, {
            parse_mode: 'HTML',
          }),
        {
          onUnrecoverable: async (err) => {
            const code = (err as { error_code?: number }).error_code;
            if (code === 403) {
              await supabase
                .from('telegram_users')
                .update({ is_active: false })
                .eq('chat_id', row.telegram_users.chat_id);
              markedInactive++;
            }
          },
        },
      );
      await supabase
        .from('bot_reminders')
        .update({ sent_at: new Date().toISOString() })
        .eq('id', row.id);
      sent++;
    } catch (err) {
      failed++;
      await supabase
        .from('bot_reminders')
        .update({
          retry_count: (row.retry_count ?? 0) + 1,
          last_error: err instanceof Error ? err.message : String(err),
        })
        .eq('id', row.id);
      console.error(
        JSON.stringify({
          level: 'error',
          msg: 'reminder send failed',
          id: row.id,
          err: err instanceof Error ? err.message : String(err),
        }),
      );
    }

    await sleep(STAGGER_MS);
  }

  return Response.json({ sent, failed, total: reminders.length, marked_inactive: markedInactive });
}

function formatReminder(
  type: string,
  opp: { title: string; deadline: string; format: string; grade_min: number; grade_max: number },
  daysLeft: number,
): string {
  const tone =
    type === '1d'
      ? 'tomorrow'
      : type === '3d'
        ? 'in 3 days'
        : type === '7d'
          ? 'in 7 days'
          : 'soon';
  const days = `${daysLeft} day${daysLeft === 1 ? '' : 's'}`;
  return [
    `<b>${escapeHtml(opp.title)}</b>`,
    '',
    `Deadline ${tone}. ${days} left.`,
    '',
    `<b>Format:</b> ${escapeHtml(opp.format)}`,
    `<b>For:</b> grades ${opp.grade_min}\u2013${opp.grade_max}`,
  ].join('\n');
}
