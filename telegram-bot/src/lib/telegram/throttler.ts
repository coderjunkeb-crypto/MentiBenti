/**
 * Mentoria Hub · Telegram Bot — flood control (transformer-throttler)
 *
 * Telegram's global Bot API limit is 30 requests/second. We stay well
 * below that with two limits:
 * - out:  25 req/s  (every outgoing API call)
 * - group: 20 req/s per chat_id  (prevents one user from saturating)
 *
 * The plugin is a transformer, not middleware — we attach it to
 * `bot.api.config.use(apiThrottler(...))`, not `bot.use(...)`. The
 * design.md example used `bot.use(throttler())` which doesn't apply
 * to this plugin; this is a small but important deviation, documented
 * in INTEGRATION.md.
 */
import { apiThrottler } from '@grammyjs/transformer-throttler';
import type { Bot } from 'grammy';

export interface ThrottlerConfig {
  /** Global outgoing limit, in req/sec. Default 25 (Telegram max is 30). */
  outPerSecond?: number;
  /** Per-chat outgoing limit, in req/sec. Default 20. */
  groupPerSecond?: number;
}

export function attachThrottler(
  bot: Bot,
  config: ThrottlerConfig = {},
): void {
  const out = config.outPerSecond ?? 25;
  const group = config.groupPerSecond ?? 20;

  bot.api.config.use(
    apiThrottler({
      group: { maxConcurrent: 1, minTime: Math.ceil(1000 / group) },
      out: { maxConcurrent: 1, minTime: Math.ceil(1000 / out) },
    }),
  );
}
