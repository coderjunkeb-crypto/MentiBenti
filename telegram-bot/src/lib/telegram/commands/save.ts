/**
 * Mentoria Hub · Telegram Bot — /save command
 *
 * Two entry points:
 * - /save <opportunity_id>          (text command)
 * - Save inline button from a card  (callback_data "save:<id>")
 *
 * On success: marks the opportunity as "saved" by inserting three
 * bot_reminders rows (7d / 3d / 1d before deadline). The user gets a
 * terse acknowledgement.
 */
import type { BotContext } from '../context';
import { insertReminder, getUserReminders, getOpportunityById } from '../supabase';
import { escapeHtml, joinBlocks } from '../format/messages';
import { daysUntil, remindAtFor } from '../utils/timezone';
import { rowToOpportunity, type Opportunity, type ReminderRow } from '../types';

interface DeadlineEntry {
  reminder: ReminderRow;
  opportunity: Opportunity;
  daysLeft: number;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(s: string): boolean {
  return UUID_RE.test(s);
}

/** Resolve which opportunity id was requested (text or callback). */
function extractOppId(ctx: BotContext): string | null {
  if (ctx.callbackQuery?.data?.startsWith('save:')) {
    return ctx.callbackQuery.data.slice('save:'.length);
  }
  const text = ctx.message?.text ?? '';
  const parts = text.split(/\s+/);
  const id = parts[1] ?? '';
  return isUuid(id) ? id : null;
}

export const saveCommand = async (ctx: BotContext): Promise<void> => {
  if (!ctx.user) {
    await ctx.reply('Profile missing. Run /start first.', { parse_mode: 'HTML' });
    return;
  }

  const oppId = extractOppId(ctx);
  if (!oppId) {
    await ctx.reply(
      'Usage: /save &lt;opportunity-id&gt;. The id is shown under each /recommend card.',
      { parse_mode: 'HTML' },
    );
    return;
  }

  const oppRow = await getOpportunityById(oppId);
  if (!oppRow) {
    await ctx.reply(`No opportunity with id <code>${escapeHtml(oppId)}</code>.`, {
      parse_mode: 'HTML',
    });
    return;
  }
  const opp = rowToOpportunity(oppRow);

  // Insert three reminder rows: 7d, 3d, 1d before deadline.
  // If the deadline is too close for 7d, we still insert (cron will see
  // remind_at < now() and fire immediately on the next tick).
  const offsets = ctx.user.reminderOffsets.length > 0
    ? ctx.user.reminderOffsets
    : [7, 3, 1];
  for (const offset of offsets) {
    const remindAt = remindAtFor(opp.deadline, offset);
    const type: ReminderRow['reminder_type'] =
      offset === 7 ? '7d' : offset === 3 ? '3d' : offset === 1 ? '1d' : '7d';
    await insertReminder({
      telegram_user_id: ctx.user.id,
      opportunity_id: opp.id,
      remind_at: remindAt.toISOString(),
      reminder_type: type,
    });
  }

  const ack = joinBlocks([
    `<b>Saved</b> \u00b7 ${escapeHtml(opp.title)}`,
    `Reminders scheduled ${offsets.join(', ')} days before deadline.`,
  ]);
  await ctx.reply(ack, { parse_mode: 'HTML' });
};

/** Callback handler invoked from the inline Save button. */
export const callbackHandler = async (ctx: BotContext): Promise<void> => {
  await saveCommand(ctx);
  await ctx.answerCallbackQuery();
};

/** /deadlines list — built from existing pending reminders + a join. */
export async function buildDeadlinesList(
  ctx: BotContext,
  filter: '7d' | '30d' | 'all',
): Promise<void> {
  if (!ctx.user) {
    await ctx.reply('Profile missing. Run /start first.', { parse_mode: 'HTML' });
    return;
  }

  const rows = await getUserReminders(ctx.user.id);
  const entries: DeadlineEntry[] = rows
    .map((r) => ({
      reminder: r,
      opportunity: rowToOpportunity(r.opportunities),
      daysLeft: daysUntil(r.opportunities.deadline),
    }))
    .sort((a, b) => a.daysLeft - b.daysLeft);

  const filtered = filterByCap(entries, filter);
  const header = deadlineHeader(filtered.length, filter);
  if (filtered.length === 0) {
    await ctx.reply(header, { parse_mode: 'HTML' });
    return;
  }

  const lines = filtered.map((entry) => {
    const dot =
      entry.daysLeft <= 1 ? '\ud83d\udd34' :
      entry.daysLeft <= 7 ? '\ud83d\udfe1' :
      '\ud83d\udfe2';
    return `<b>${escapeHtml(entry.opportunity.title)}</b> ${dot} \u00b7 ${entry.daysLeft}d`;
  });

  await ctx.reply(joinBlocks([header, ...lines]), { parse_mode: 'HTML' });
}

function filterByCap(entries: DeadlineEntry[], filter: '7d' | '30d' | 'all'): DeadlineEntry[] {
  if (filter === 'all') return entries;
  const cap = filter === '7d' ? 7 : 30;
  return entries.filter((e) => e.daysLeft > 0 && e.daysLeft <= cap);
}

function deadlineHeader(count: number, filter: '7d' | '30d' | 'all'): string {
  const label = filter === '7d' ? 'next 7 days' : filter === '30d' ? 'next 30 days' : 'all saved';
  if (count === 0) {
    return `<b>Deadlines</b> \u00b7 ${label}\n\nNothing saved yet. Use /save to track one.`;
  }
  return `<b>Deadlines</b> \u00b7 ${label} \u00b7 ${count} item${count === 1 ? '' : 's'}`;
}
