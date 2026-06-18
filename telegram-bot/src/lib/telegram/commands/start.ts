/**
 * Mentoria Hub · Telegram Bot — /start command
 *
 * State machine (no @grammyjs/conversations to avoid SessionFlavor conflicts):
 *   step 'new'           → ask locale
 *   step 'awaitingLocale'→ consume locale callback, ask grade
 *   step 'awaitingGrade' → consume grade callback, ask interests (multi)
 *   step 'awaitingInterests' → consume interest callbacks, on 'done' ask format
 *   step 'awaitingFormat'→ consume format callback, persist profile, done
 *
 * State is in ctx.session.start. Cleared after a successful completion.
 * Persists to telegram_users via upsertUserByChatId.
 */
import type { BotContext } from '../context';
import { upsertUserByChatId } from '../supabase';
import { rowToUser } from '../types';
import {
  formatKeyboard,
  gradeKeyboard,
  interestsKeyboard,
  localeKeyboard,
} from '../format/keyboards';
import { escapeHtml, joinBlocks, welcomeMessage } from '../format/messages';

interface StartSession {
  step: 'new' | 'awaitingLocale' | 'awaitingGrade' | 'awaitingInterests' | 'awaitingFormat';
  pendingLocale?: 'en' | 'ru' | 'kz';
  pendingGrade?: number;
  pendingInterests: string[];
  pendingFormat?: 'online' | 'offline' | 'hybrid';
}

const empty: StartSession = { step: 'new', pendingInterests: [] };

export const startCommand = async (ctx: BotContext): Promise<void> => {
  const session = (ctx.session as unknown as { start?: StartSession }) ?? {};
  if (!session.start) session.start = { ...empty };
  session.start.step = 'awaitingLocale';

  await ctx.reply(welcomeMessage(ctx.user), {
    reply_markup: localeKeyboard(),
    parse_mode: 'HTML',
  });
};

const consumeLocale = async (ctx: BotContext, raw: string): Promise<void> => {
  const locale: 'en' | 'ru' | 'kz' =
    raw === 'ru' || raw === 'kz' ? raw : 'en';
  const session = (ctx.session as unknown as { start?: StartSession });
  if (!session.start) return;
  session.start.pendingLocale = locale;
  session.start.step = 'awaitingGrade';
  await ctx.reply('Grade:', { reply_markup: gradeKeyboard() });
};

const consumeGrade = async (ctx: BotContext, raw: string): Promise<number | null> => {
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 8 || n > 12) return null;
  const session = (ctx.session as unknown as { start?: StartSession });
  if (!session.start) return null;
  session.start.pendingGrade = n;
  session.start.step = 'awaitingInterests';
  await ctx.reply('Pick interests (multi-select), then Done.', {
    reply_markup: interestsKeyboard(session.start.pendingInterests),
  });
  return n;
};

const toggleInterest = async (ctx: BotContext, tag: string): Promise<void> => {
  const session = (ctx.session as unknown as { start?: StartSession });
  if (!session.start) return;
  const set = new Set(session.start.pendingInterests);
  if (set.has(tag)) set.delete(tag);
  else set.add(tag);
  session.start.pendingInterests = [...set];
  await ctx.editMessageReplyMarkup({
    reply_markup: interestsKeyboard(session.start.pendingInterests),
  });
};

const finishInterests = async (ctx: BotContext): Promise<void> => {
  const session = (ctx.session as unknown as { start?: StartSession });
  if (!session.start) return;
  if (session.start.pendingInterests.length === 0) {
    await ctx.answerCallbackQuery('Pick at least one.');
    return;
  }
  session.start.step = 'awaitingFormat';
  await ctx.editMessageReplyMarkup({ reply_markup: undefined });
  await ctx.reply('Format preference:', { reply_markup: formatKeyboard() });
};

const finishOnboarding = async (ctx: BotContext, raw: string): Promise<void> => {
  const fmt: 'online' | 'offline' | 'hybrid' =
    raw === 'offline' || raw === 'hybrid' ? raw : 'online';
  const session = (ctx.session as unknown as { start?: StartSession });
  if (!session.start) return;
  const { pendingLocale, pendingGrade, pendingInterests } = session.start;
  if (!pendingLocale || pendingGrade === undefined) {
    await ctx.reply('Onboarding state lost. /start again.');
    return;
  }
  const chatId = ctx.chat?.id;
  if (chatId === undefined) return;
  const updated = await upsertUserByChatId(chatId, {
    locale: pendingLocale,
    grade: pendingGrade,
    interests: pendingInterests,
    format_pref: fmt,
    onboarding_state: 'completed',
    last_seen_at: new Date().toISOString(),
  });
  ctx.user = rowToUser(updated);
  session.start = { ...empty };

  const final = joinBlocks([
    '<b>Profile saved</b>',
    `${escapeHtml(pendingLocale.toUpperCase())} · grade ${pendingGrade} · ${escapeHtml(fmt)}`,
    `${escapeHtml(pendingInterests.join(', '))}`,
    'Use /recommend for the top picks. /deadlines to see what you have saved. /settings to adjust.',
  ]);
  await ctx.editMessageReplyMarkup({ reply_markup: undefined });
  await ctx.reply(final, { parse_mode: 'HTML' });
};

/**
 * Inline callback handler for the /start onboarding state machine.
 * Wired from bot.ts via the global callback_query:data router.
 */
export async function startCallback(ctx: BotContext, data: string): Promise<void> {
  if (data.startsWith('locale:')) {
    await consumeLocale(ctx, data.slice('locale:'.length));
    await ctx.answerCallbackQuery();
    return;
  }
  if (data.startsWith('grade:')) {
    const n = await consumeGrade(ctx, data.slice('grade:'.length));
    await ctx.answerCallbackQuery(n === null ? 'Invalid grade' : undefined);
    return;
  }
  if (data.startsWith('int:')) {
    const tag = data.slice('int:'.length);
    if (tag === 'done') await finishInterests(ctx);
    else await toggleInterest(ctx, tag);
    await ctx.answerCallbackQuery();
    return;
  }
  if (data.startsWith('fmt:')) {
    await finishOnboarding(ctx, data.slice('fmt:'.length));
    await ctx.answerCallbackQuery();
    return;
  }
  await ctx.answerCallbackQuery();
}
