/**
 * Mentoria Hub · Telegram Bot — /deadlines command
 *
 * Renders the user's pending reminders (saved opportunities that haven't
 * fired yet), grouped by urgency. Inline filter buttons toggle the time
 * window: next 7d / next 30d / all.
 */
import type { BotContext } from '../context';
import { buildDeadlinesList } from './save';
import { deadlineFilterKeyboard } from '../format/keyboards';

export const deadlinesCommand = async (ctx: BotContext): Promise<void> => {
  await buildDeadlinesList(ctx, '30d');
  await ctx.reply('Filter:', {
    parse_mode: 'HTML',
    reply_markup: deadlineFilterKeyboard(),
  });
};

/**
 * Inline filter callback. Reads `deadline_filter:7|30|all`, rebuilds
 * the list, and edits the original message in-place.
 */
export const callbackHandler = async (ctx: BotContext): Promise<void> => {
  const data = ctx.callbackQuery?.data ?? '';
  const value = data.split(':')[1] ?? '30';
  const filter: '7d' | '30d' | 'all' =
    value === '7' ? '7d' : value === 'all' ? 'all' : '30d';
  await buildDeadlinesList(ctx, filter);
  await ctx.answerCallbackQuery();
};
