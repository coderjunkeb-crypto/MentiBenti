/**
 * Mentoria Hub · Telegram Bot — /recommend command
 *
 * - Loads the user's profile (ctx.user, already set by load-user middleware).
 * - If the profile is incomplete, redirects to /start.
 * - Otherwise fetches all opportunities, scores them, takes the top 3,
 *   and renders one message per opportunity with inline Save / Hide /
 *   Open-in-Hub buttons.
 */
import { InlineKeyboard } from 'grammy';
import type { BotContext } from '../context';
import { fetchAllOpportunities } from '../recommend/filter';
import { rankOpportunities } from '../recommend/scoring';
import { opportunityCard, opportunityCardShort, joinBlocks } from '../format/messages';
import { opportunityKeyboard } from '../format/keyboards';
import { daysUntil } from '../utils/timezone';

export const recommendCommand = async (ctx: BotContext): Promise<void> => {
  if (!ctx.user || ctx.user.grade === null) {
    await ctx.reply(
      'Set up a profile first \u2192 /start. The recommender needs grade + interests.',
      { parse_mode: 'HTML' },
    );
    return;
  }

  const opps = await fetchAllOpportunities();
  if (opps.length === 0) {
    await ctx.reply(
      'No opportunities in the catalog yet. Check back after the next catalog update.',
      { parse_mode: 'HTML' },
    );
    return;
  }

  const ranked = rankOpportunities(opps, ctx.user, 3);
  if (ranked.length === 0) {
    await ctx.reply(
      'Nothing matches your profile yet. Try /settings to widen your interests or grade.',
      { parse_mode: 'HTML' },
    );
    return;
  }

  // One card per message keeps things readable in mobile. The first
  // message is the summary header; subsequent messages each carry an
  // opportunity + its keyboard.
  const headerLines = [
    '<b>Top picks for you</b>',
    ...ranked.map((s) =>
      opportunityCardShort(
        s.opportunity,
        daysUntil(s.opportunity.deadline),
        s.reasons,
      ),
    ),
    '<i>Tap Save to add to your deadlines. Open in Hub to read the full program.</i>',
  ];
  await ctx.reply(joinBlocks(headerLines), { parse_mode: 'HTML' });

  for (const scored of ranked) {
    const card = opportunityCard(
      scored.opportunity,
      daysUntil(scored.opportunity.deadline),
      scored.reasons,
    );
    const kb = opportunityKeyboard(scored.opportunity.id, ctx.webAppUrl);
    await ctx.reply(card, { parse_mode: 'HTML', reply_markup: kb });
  }
};

/** Placeholder for a future "Show more" action — keeps the type stable. */
export const _recommendCallbackHandler = async (
  _ctx: BotContext,
): Promise<void> => {
  // No-op for v1. /recommend has no inline sub-state.
  await _ctx.answerCallbackQuery();
};

// Suppress unused-import warning for InlineKeyboard in environments where
// the future button won't be needed yet.
void InlineKeyboard;
