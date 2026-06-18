/**
 * Mentoria Hub · Telegram Bot — log-event middleware
 *
 * Inserts one row into bot_events per update, with:
 * - chat_id_hash: shortChatHash (PII-safe)
 * - command: '/start', '/recommend', etc., null for non-command messages
 * - intent: callback_query data prefix, or 'message' for plain text
 * - response_time_ms: ms from update received to middleware exit
 *
 * Writes are best-effort — failures are logged but never block the update.
 */
import { insertBotEvent } from '../supabase';
import { shortChatHash } from '../utils/hash';
import type { BotContext } from '../context';

function extractCommand(text: string | undefined): string | null {
  if (!text) return null;
  if (!text.startsWith('/')) return null;
  // /command@botname → /command
  const head = text.split(/\s+/, 1)[0] ?? text;
  const at = head.indexOf('@');
  return at > 0 ? head.slice(0, at) : head;
}

function extractIntent(ctx: BotContext): string {
  if (ctx.callbackQuery?.data) {
    const colon = ctx.callbackQuery.data.indexOf(':');
    return colon > 0 ? ctx.callbackQuery.data.slice(0, colon) : 'callback';
  }
  if (ctx.message?.text) return 'message';
  if (ctx.message) return `message:${ctx.message.entities?.[0]?.type ?? 'unknown'}`;
  return 'unknown';
}

function extractPayload(ctx: BotContext): Record<string, unknown> {
  if (ctx.callbackQuery?.data) {
    return { data: ctx.callbackQuery.data };
  }
  if (ctx.message?.text) {
    return { length: ctx.message.text.length };
  }
  return {};
}

export async function logEvent(
  ctx: BotContext,
  next: () => Promise<void>,
): Promise<void> {
  const startedAt = Date.now();
  const chatId = ctx.chat?.id;
  const command = extractCommand(ctx.message?.text);

  // Run downstream first; log after, so we have response_time_ms.
  await next();

  const responseTime = Date.now() - startedAt;

  // Fire-and-forget. insertBotEvent swallows DB errors itself.
  void insertBotEvent({
    chat_id_hash: chatId !== undefined ? shortChatHash(chatId) : 'no-chat',
    command,
    intent: extractIntent(ctx),
    payload: extractPayload(ctx),
    response_time_ms: responseTime,
    error_code: null,
  });
}
