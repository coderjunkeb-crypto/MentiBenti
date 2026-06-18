/**
 * Mentoria Hub · Telegram Bot — load-user middleware
 *
 * On every incoming update:
 * 1. If a telegram_users row exists for this chat_id → attach it to ctx.user.
 * 2. If not → upsert a fresh row with the defaults from 001 schema and
 *    attach it. We upsert (not insert) so retries are safe.
 *
 * We never block the bot for a missing user: an unknown chat still gets
 * `ctx.user = null` and any command can check for that case explicitly.
 */
import { getUserByChatId, upsertUserByChatId } from '../supabase';
import { rowToUser } from '../types';
import { shortChatHash } from '../utils/hash';
import type { BotContext } from '../context';

export async function loadUser(
  ctx: BotContext,
  next: () => Promise<void>,
): Promise<void> {
  const chatId = ctx.chat?.id;
  if (chatId === undefined) {
    // No chat context (e.g. an inline_query). Skip user loading.
    ctx.user = null;
    await next();
    return;
  }

  try {
    const existing = await getUserByChatId(chatId);
    if (existing) {
      ctx.user = rowToUser(existing);
      await next();
      return;
    }

    // First contact — upsert a new row.
    const from = ctx.from;
    const created = await upsertUserByChatId(chatId, {
      username: from?.username ?? null,
      first_name: from?.first_name ?? null,
      locale: (from?.language_code === 'ru' || from?.language_code === 'kz')
        ? from.language_code
        : 'en',
      last_seen_at: new Date().toISOString(),
    });
    ctx.user = rowToUser(created);
  } catch (err) {
    // Swallow + log. The next middleware can still run; the command
    // can decide to redirect to /start if ctx.user is null.
    // eslint-disable-next-line no-console
    console.error(
      JSON.stringify({
        level: 'error',
        msg: 'loadUser failed',
        chat_id_hash: shortChatHash(chatId),
        err: err instanceof Error ? err.message : String(err),
      }),
    );
    ctx.user = null;
  }

  await next();
}
