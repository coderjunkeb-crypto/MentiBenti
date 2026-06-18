/**
 * Mentoria Hub · Telegram Bot — /help command
 *
 * Renders a single static help message. No DB access. Designed to fit
 * in a few hundred characters so a single Telegram message is enough.
 */
import { InlineKeyboard } from 'grammy';
import type { BotContext } from '../context';
import { joinBlocks } from '../format/messages';

export const helpCommand = async (ctx: BotContext): Promise<void> => {
  const body = joinBlocks([
    '<b>Mentoria Hub</b> \u00b7 commands',
    '/start \u2014 set up your profile (locale, grade, interests, format)',
    '/recommend \u2014 top 3 opportunities that match your profile',
    '/deadlines \u2014 list of saved items, sorted by deadline',
    '/save &lt;id&gt; \u2014 add an opportunity to your list',
    '/settings \u2014 change locale, timezone, or reminder cadence',
    '/help \u2014 this message',
    'Tap a button below to begin.',
  ]);

  await ctx.reply(body, {
    parse_mode: 'HTML',
    reply_markup: new InlineKeyboard().text('Run /start', 'cmd:start'),
  });
};
