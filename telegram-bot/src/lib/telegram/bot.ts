/**
 * Mentoria Hub · Telegram Bot — main entry
 *
 * Wires grammY Bot instance, middleware chain, sessions, commands, and the
 * callback_query router.
 *
 * Chain order (outer → inner):
 *   1. errorWrap       — catches anything, writes to dead-letter
 *   2. logEvent        — records every interaction
 *   3. session         — in-memory session
 *   4. webAppUrl + loadUser — attaches ctx.user
 *   5. rateLimit       — per-user 10 cmd/min new, 30 verified
 *   6. transformer-throttler
 *   7. /ratelimiter    — global API rate limiter (25/s)
 *   8. command & callback handlers
 */
import { Bot, session } from 'grammy';
import { limit } from '@grammyjs/ratelimiter';

import { loadEnv } from './config';
import { errorWrap } from './middleware/error-wrap';
import { logEvent } from './middleware/log-event';
import { loadUser } from './middleware/load-user';
import { rateLimit } from './middleware/rate-limit';

import { startCommand, startCallback } from './commands/start';
import { helpCommand } from './commands/help';
import { recommendCommand } from './commands/recommend';
import { deadlinesCommand, callbackHandler as deadlinesCallback } from './commands/deadlines';
import { saveCommand, callbackHandler as saveCallback } from './commands/save';
import { settingsCommand, callbackHandler as settingsCallback } from './commands/settings';
import { adminCommands } from './commands/admin';

import { attachThrottler } from './throttler';
import type { BotContext, SessionData } from './context';

export const WEBAPP_BASE_URL_ENV = 'APP_WEBAPP_URL';

let cached: Bot<BotContext> | null = null;

export function buildBot(): Bot<BotContext> {
  if (cached) return cached;
  const env = loadEnv();
  const webAppUrl = process.env[WEBAPP_BASE_URL_ENV] ?? 'https://mentoria-hub.vercel.app/mini-app';

  const bot = new Bot<BotContext>(env.TELEGRAM_BOT_TOKEN);

  // 1. Outermost: catch every error and persist it.
  bot.use(errorWrap);
  // 2. Per-update audit log.
  bot.use(logEvent);
  // 3. In-memory session. Runtime works fine; we cast because grammY's
  // session<Context> generic doesn't accept our extended BotContext directly.
  bot.use(
    session({
      initial: (): SessionData => ({}),
    }) as never,
  );
  // 4. Per-chat user load. After this, ctx.user is always set.
  bot.use(async (ctx, next) => {
    ctx.webAppUrl = webAppUrl;
    await loadUser(ctx, next);
  });
  // 5. Per-user rate limit (10/min new, 30/min verified).
  bot.use(rateLimit);
  // 6. Transformer throttler — configures bot.api.config.
  attachThrottler(bot as never);
  // 7. Global rate limiter (25/s) — under Telegram's 30/s cap.
  bot.use(
    limit({
      timeFrame: 1000,
      limit: 25,
      onLimitExceeded: async (c) => {
        await c.reply('Slow down a bit. One moment.');
      },
    }),
  );

  // 8. Command handlers
  bot.command('start', startCommand);
  bot.command('help', helpCommand);
  bot.command('recommend', recommendCommand);
  bot.command('deadlines', deadlinesCommand);
  bot.command('save', saveCommand);
  bot.command('settings', settingsCommand);
  bot.command(['stats', 'broadcast'], adminCommands);

  // 9. Inline callback router. One place to add new prefixes.
  bot.on('callback_query:data', async (ctx) => {
    const data = ctx.callbackQuery.data;
    if (data.startsWith('save:') || data === 'cmd:save') {
      return saveCallback(ctx);
    }
    if (data.startsWith('hide:')) {
      await ctx.answerCallbackQuery('Hidden');
      return;
    }
    if (data === 'cmd:start') {
      return startCommand(ctx);
    }
    if (data.startsWith('deadline_filter:')) {
      return deadlinesCallback(ctx);
    }
    if (
      data.startsWith('locale:') ||
      data.startsWith('grade:') ||
      data.startsWith('int:') ||
      data.startsWith('fmt:') ||
      data.startsWith('settings:') ||
      data.startsWith('rem:')
    ) {
      // /start onboarding state machine + /settings.
      if (data.startsWith('locale:') || data.startsWith('grade:') || data.startsWith('int:') || data.startsWith('fmt:')) {
        return startCallback(ctx, data);
      }
      return settingsCallback(ctx);
    }
    await ctx.answerCallbackQuery();
  });

  // 10. Last-line error handler.
  bot.catch((err) => {
    // eslint-disable-next-line no-console
    console.error(
      JSON.stringify({
        level: 'error',
        err: err.message,
        stack: err.stack,
        update_id: err.ctx?.update?.update_id,
      }),
    );
  });

  cached = bot;
  return bot;
}

/** Test-only — clears the cached bot. */
export function _resetBot(): void {
  cached = null;
}
