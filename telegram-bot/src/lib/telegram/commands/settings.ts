/**
 * Mentoria Hub · Telegram Bot — /settings command
 *
 * Three sub-actions:
 * - settings:locale   → show locale picker, write on click
 * - settings:timezone → show timezone options, write on click
 * - settings:reminders → show reminder cadence presets, write on click
 *
 * The plain /settings command renders a summary of the current profile
 * plus a submenu keyboard.
 */
import type { BotContext } from '../context';
import { upsertUserByChatId } from '../supabase';
import { rowToUser } from '../types';
import { profileSummary } from '../format/messages';
import {
  localeKeyboard,
  reminderOffsetsKeyboard,
  settingsKeyboard,
} from '../format/keyboards';

export const settingsCommand = async (ctx: BotContext): Promise<void> => {
  if (!ctx.user) {
    await ctx.reply('Profile missing. Run /start first.', { parse_mode: 'HTML' });
    return;
  }
  await ctx.reply(profileSummary(ctx.user), {
    parse_mode: 'HTML',
    reply_markup: settingsKeyboard(),
  });
};

async function applyUpdate(
  ctx: BotContext,
  patch: Parameters<typeof upsertUserByChatId>[1],
): Promise<void> {
  const chatId = ctx.chat?.id;
  if (chatId === undefined) return;
  const updated = await upsertUserByChatId(chatId, {
    ...patch,
    last_seen_at: new Date().toISOString(),
  });
  ctx.user = rowToUser(updated);
  await ctx.answerCallbackQuery('Updated');
  await ctx.reply(profileSummary(ctx.user), {
    parse_mode: 'HTML',
    reply_markup: settingsKeyboard(),
  });
}

export const callbackHandler = async (ctx: BotContext): Promise<void> => {
  const data = ctx.callbackQuery?.data ?? '';

  if (data === 'settings:locale') {
    await ctx.answerCallbackQuery();
    await ctx.reply('Pick a language:', {
      parse_mode: 'HTML',
      reply_markup: localeKeyboard(),
    });
    return;
  }

  if (data === 'settings:timezone') {
    await ctx.answerCallbackQuery();
    await ctx.reply(
      'Current timezone: <b>' +
        (ctx.user?.timezone ?? 'Asia/Almaty') +
        '</b>\nTo change, send a message: <code>/tz Asia/Qyzylorda</code>',
      { parse_mode: 'HTML' },
    );
    return;
  }

  if (data === 'settings:reminders') {
    await ctx.answerCallbackQuery();
    await ctx.reply('Reminder cadence:', {
      parse_mode: 'HTML',
      reply_markup: reminderOffsetsKeyboard(),
    });
    return;
  }

  if (data.startsWith('locale:')) {
    const raw = data.split(':')[1] ?? '';
    if (raw === 'en' || raw === 'ru' || raw === 'kz') {
      await applyUpdate(ctx, { locale: raw });
    }
    return;
  }

  if (data.startsWith('rem:')) {
    // rem:{7,3,1} → parse offsets
    const inside = data.slice('rem:'.length).replace(/[{}]/g, '');
    const parsed = inside
      .split(',')
      .map((s) => Number.parseInt(s, 10))
      .filter((n) => Number.isFinite(n) && n > 0);
    if (parsed.length > 0) {
      await applyUpdate(ctx, { reminder_offsets: parsed });
    }
    return;
  }
};
