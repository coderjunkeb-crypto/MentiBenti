/**
 * Mentoria Hub · Telegram Bot — outermost error-wrap middleware
 *
 * Catches any uncaught error from downstream middleware or commands,
 * writes a bot_errors row, and replies with a short, neutral apology.
 *
 * We intentionally don't surface the original error to the user — that
 * would leak implementation details and confuse the user. We also don't
 * re-throw — grammY's bot.catch handler is the last line of defense.
 */
import { recordDeadLetter, deadLetterFromError } from '../utils/dead-letter';
import { shortChatHash } from '../utils/hash';
import type { BotContext } from '../context';

const ERROR_REPLY = 'Something went wrong. Try again in a moment.';

export async function errorWrap(
  ctx: BotContext,
  next: () => Promise<void>,
): Promise<void> {
  try {
    await next();
  } catch (err) {
    const chatId = ctx.chat?.id;
    const chatIdHash = chatId !== undefined ? shortChatHash(chatId) : null;
    const command =
      ctx.message?.text?.startsWith('/') ? ctx.message.text.split(/\s+/, 1)[0] ?? null : null;

    // Persist to dead-letter. recordDeadLetter swallows DB errors.
    await recordDeadLetter(
      deadLetterFromError(err, { chatIdHash, command }),
    );

    // User-facing reply. Use try/catch — we might be inside another
    // failure path (e.g. the network is down).
    try {
      await ctx.reply(ERROR_REPLY, { parse_mode: 'HTML' });
    } catch {
      // Swallow. The dead-letter row is the source of truth.
    }
  }
}
