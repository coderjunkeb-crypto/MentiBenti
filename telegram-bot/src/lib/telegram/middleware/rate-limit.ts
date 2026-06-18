/**
 * Mentoria Hub · Telegram Bot — per-user rate limit middleware
 *
 * Two thresholds (per design.md §3):
 * - Verified users (is_admin OR onboarding_state='completed') → 30 cmd/min
 * - New users                                  → 10 cmd/min
 *
 * Implemented as an in-memory sliding window. For multi-instance deploys
 * swap the storage to Redis (the @grammyjs/ratelimiter plugin already
 * supports it via storageClient).
 */
import type { BotContext } from '../context';
import { shortChatHash } from '../utils/hash';

const MS_PER_MINUTE = 60_000;
const NEW_LIMIT = 10;
const VERIFIED_LIMIT = 30;

interface WindowEntry {
  timestamps: number[];
  limit: number;
}

const windows = new Map<number, WindowEntry>();

function resolveLimit(user: BotContext['user']): number {
  if (user?.isAdmin || user?.onboardingState === 'completed') {
    return VERIFIED_LIMIT;
  }
  return NEW_LIMIT;
}

function recordAndCheck(chatId: number, limit: number, now: number): boolean {
  const cutoff = now - MS_PER_MINUTE;
  const existing = windows.get(chatId);
  const previous = existing?.timestamps ?? [];
  const pruned = previous.filter((t) => t > cutoff);
  if (pruned.length >= limit) {
    windows.set(chatId, { timestamps: pruned, limit });
    return false;
  }
  pruned.push(now);
  windows.set(chatId, { timestamps: pruned, limit });
  return true;
}

/** Test-only — clears the in-memory window store. */
export function _resetRateLimitState(): void {
  windows.clear();
}

/**
 * Middleware. Returns 429-ish reply (a short warning) when the user is
 * over the cap; otherwise passes through.
 *
 * Skipped for non-message updates (callback_query, inline_query).
 */
export async function rateLimit(
  ctx: BotContext,
  next: () => Promise<void>,
): Promise<void> {
  const chatId = ctx.chat?.id;
  if (chatId === undefined) {
    await next();
    return;
  }

  const limit = resolveLimit(ctx.user);
  const allowed = recordAndCheck(chatId, limit, Date.now());
  if (!allowed) {
    try {
      await ctx.reply(
        'Slow down. One command per moment is enough. Wait 60 seconds and try again.',
      );
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error(
        JSON.stringify({
          level: 'error',
          msg: 'rateLimit reply failed',
          chat_id_hash: shortChatHash(chatId),
          err: err instanceof Error ? err.message : String(err),
        }),
      );
    }
    return;
  }

  await next();
}
