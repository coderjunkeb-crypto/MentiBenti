/**
 * Mentoria Hub · Telegram Bot — /stats and /broadcast admin commands
 *
 * /stats
 *   Returns a small dashboard of:
 *     - active users in last 24h
 *     - reminders sent in last 24h
 *     - open errors (unresolved)
 *     - top 5 most-recent error messages
 *
 * /broadcast <message>
 *   Sends a plain HTML message to every active telegram_user.
 *   50ms stagger between sends to stay under Telegram's 30 msg/s cap.
 *
 * Both commands check is_admin on the loaded user before doing anything.
 * The TELEGRAM_ADMIN_IDS env var is a fallback for bot operators that
 * haven't been promoted via the database yet.
 */
import { createClient } from '@supabase/supabase-js';
import type { Bot } from 'grammy';
import { loadEnv } from '../config';
import { getSupabase } from '../supabase';
import { sendWithRetry } from '../utils/retry';
import { shortChatHash } from '../utils/hash';
import { escapeHtml, joinBlocks } from '../format/messages';
import type { BotContext } from '../context';

const BROADCAST_STAGGER_MS = 50;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Resolve the admin allowlist (DB is_admin OR env-allowlisted chat_ids). */
function isAdminUser(ctx: BotContext): boolean {
  if (ctx.user?.isAdmin) return true;
  if (!ctx.chat) return false;
  const env = loadEnv();
  return env.TELEGRAM_ADMIN_IDS.includes(ctx.chat.id);
}

export async function statsCommand(ctx: BotContext): Promise<void> {
  if (!isAdminUser(ctx)) {
    await ctx.reply('Admin only.', { parse_mode: 'HTML' });
    return;
  }

  const sb = getSupabase();
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const [activeRes, remindersRes, errorsRes] = await Promise.all([
    sb
      .from('telegram_users')
      .select('id', { count: 'exact', head: true })
      .eq('is_active', true)
      .gte('last_seen_at', since24h),
    sb
      .from('bot_reminders')
      .select('id', { count: 'exact', head: true })
      .gte('sent_at', since24h),
    sb
      .from('bot_errors')
      .select('error_message, created_at')
      .is('resolved_at', null)
      .order('created_at', { ascending: false })
      .limit(5),
  ]);

  const lines = [
    '<b>Bot stats (24h)</b>',
    `Active users: <b>${activeRes.count ?? 0}</b>`,
    `Reminders sent: <b>${remindersRes.count ?? 0}</b>`,
    `Open errors: <b>${errorsRes.data?.length ?? 0}</b>`,
  ];
  if (errorsRes.data && errorsRes.data.length > 0) {
    lines.push('', '<b>Recent errors</b>');
    for (const err of errorsRes.data) {
      lines.push(`<code>${escapeHtml(err.error_message.slice(0, 80))}</code>`);
    }
  }
  await ctx.reply(joinBlocks(lines), { parse_mode: 'HTML' });
}

export async function broadcastCommand(
  ctx: BotContext,
  bot: Bot,
): Promise<void> {
  if (!isAdminUser(ctx)) {
    await ctx.reply('Admin only.', { parse_mode: 'HTML' });
    return;
  }
  const text = ctx.message?.text ?? '';
  const payload = text.replace(/^\/broadcast(@\w+)?\s*/, '').trim();
  if (payload.length === 0) {
    await ctx.reply('Usage: /broadcast &lt;message&gt;', { parse_mode: 'HTML' });
    return;
  }

  const sb = createClient(
    loadEnv().NEXT_PUBLIC_SUPABASE_URL,
    loadEnv().SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false } },
  );
  const { data: targets, error } = await sb
    .from('telegram_users')
    .select('chat_id')
    .eq('is_active', true);

  if (error || !targets) {
    await ctx.reply(`Broadcast query failed: ${escapeHtml(error?.message ?? 'no data')}`, {
      parse_mode: 'HTML',
    });
    return;
  }

  let sent = 0;
  let failed = 0;
  for (const row of targets) {
    try {
      await sendWithRetry(
        () =>
          bot.api.sendMessage(row.chat_id, payload, {
            parse_mode: 'HTML',
          }),
        {
          onUnrecoverable: async (err) => {
            const code = (err as { error_code?: number }).error_code;
            if (code === 403) {
              await sb
                .from('telegram_users')
                .update({ is_active: false })
                .eq('chat_id', row.chat_id);
            }
          },
        },
      );
      sent += 1;
    } catch (err) {
      failed += 1;
      // eslint-disable-next-line no-console
      console.error(
        JSON.stringify({
          level: 'error',
          msg: 'broadcast send failed',
          chat_id_hash: shortChatHash(row.chat_id),
          err: err instanceof Error ? err.message : String(err),
        }),
      );
    }
    await sleep(BROADCAST_STAGGER_MS);
  }

  await ctx.reply(
    `<b>Broadcast done</b> \u00b7 sent <b>${sent}</b> \u00b7 failed <b>${failed}</b> \u00b7 total <b>${targets.length}</b>`,
    { parse_mode: 'HTML' },
  );
}

/**
 * Combined handler for /stats and /broadcast. The bot.ts entry point
 * registers this against both commands.
 */
export const adminCommands = async (ctx: BotContext): Promise<void> => {
  const command = ctx.message?.text?.split(/\s+/, 1)[0] ?? '';
  if (command === '/stats') return statsCommand(ctx);
  if (command === '/broadcast') {
    // The Bot instance is attached on the context by the app-side
    // webhook route; for the library-level entry we accept the bot
    // off ctx.me and use its API. Most webhook routes do the same.
    const bot = (ctx as unknown as { me: Bot }).me;
    if (!bot) {
      // Library-only mode: ask the user to wire the bot in.
      await ctx.reply('Broadcast requires the live Bot instance. Wire it in app/webhook/route.ts.', {
        parse_mode: 'HTML',
      });
      return;
    }
    return broadcastCommand(ctx, bot);
  }
};
