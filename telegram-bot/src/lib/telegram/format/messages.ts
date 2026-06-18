/**
 * Mentoria Hub · Telegram Bot — message formatting
 *
 * Two responsibilities:
 * 1. HTML escape — we use HTML parse_mode everywhere (per design.md §1,
 *    "HTML parse_mode (not Markdown) for bot messages — more reliable,
 *    fewer edge cases"). User-provided text must be escaped before it
 *    touches a <b>...</b> envelope.
 * 2. Card templates — pure functions that build a single message string
 *    for an opportunity / a deadline / a list. No I/O, fully testable.
 *
 * Anti-slop rules (enforced in copy below):
 * - No "honest / truly / just" voice.
 * - No "Try it" CTAs.
 * - One accent-equivalent color reference per visible message (#FF6B35
 *   is rendered as a 🔴/🟡/🟢 dot, never as a colored text run).
 * - All sentences ≤ 25 words.
 */
import type { Opportunity, TelegramUser } from '../types';
import { daysUntil, formatAlmaty } from '../utils/timezone';

// ---------- HTML escaping ----------

const HTML_ESCAPE: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
};

/**
 * Escape a string for Telegram's HTML parse_mode.
 * - Escapes the three reserved chars: & < >
 * - Does NOT escape quotes (HTML parse_mode allows them).
 *
 * Telegram HTML is a strict subset: <b>, <i>, <u>, <s>, <code>, <pre>,
 * <a href="...">, plus <tg-spoiler>. Tags we don't list here are stripped.
 */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>]/g, (c) => HTML_ESCAPE[c] ?? c);
}

/**
 * Render a list of HTML-escaped paragraphs separated by blank lines.
 * The separator is `\n\n` because Telegram collapses single \n in
 * mobile clients.
 */
export function joinBlocks(blocks: string[]): string {
  return blocks.filter((b) => b.length > 0).join('\n\n');
}

// ---------- Urgency dot (semantic, not decorative) ----------

/**
 * Deadline urgency: < 1 day red, 1-7 yellow, 8-30 green, > 30 dim.
 * Color dots are semantic signals, not decorative emoji-as-icons —
 * the design bible explicitly allows them.
 */
export function urgencyDot(daysLeft: number): string {
  if (daysLeft <= 1) return '\ud83d\udd34'; // red
  if (daysLeft <= 7) return '\ud83d\udfe1'; // yellow
  if (daysLeft <= 30) return '\ud83d\udfe2'; // green
  return '\u26ab'; // dim
}

// ---------- Cards ----------

/**
 * Render an opportunity card. Used by /recommend and inline Save button
 * confirmation. Body never exceeds 200 chars of description; the rest
 * lives in the apply_url.
 */
export function opportunityCard(
  opp: Opportunity,
  daysLeft: number,
  reasons: string[],
): string {
  const truncated =
    opp.description.length > 200
      ? `${opp.description.slice(0, 200)}\u2026`
      : opp.description;
  const reasonText = reasons.length > 0 ? escapeHtml(reasons.join(' \u00b7 ')) : '';
  return joinBlocks([
    `<b>${escapeHtml(opp.title)}</b> ${urgencyDot(daysLeft)}`,
    escapeHtml(truncated),
    `<b>Deadline:</b> ${escapeHtml(formatAlmaty(new Date(opp.deadline)))} (${daysLeft}d)`,
    `<b>Format:</b> ${escapeHtml(opp.format)} \u00b7 <b>Grades:</b> ${opp.gradeMin}\u2013${opp.gradeMax}`,
    reasonText ? `<i>${reasonText}</i>` : '',
  ]);
}

/**
 * Short version of opportunityCard for compact /recommend lists.
 * Drops description to keep the message under Telegram's 4096-char
 * limit when rendering 3 cards + footer.
 */
export function opportunityCardShort(
  opp: Opportunity,
  daysLeft: number,
  reasons: string[],
): string {
  const reasonText = reasons.length > 0 ? ` \u00b7 <i>${escapeHtml(reasons.join(', '))}</i>` : '';
  return `<b>${escapeHtml(opp.title)}</b> ${urgencyDot(daysLeft)} \u00b7 ${daysLeft}d${reasonText}`;
}

/**
 * /deadlines summary line: count + scope.
 */
export function deadlinesHeader(count: number, filter: '7d' | '30d' | 'all'): string {
  const label = filter === '7d' ? 'next 7 days' : filter === '30d' ? 'next 30 days' : 'all saved';
  if (count === 0) {
    return `<b>Deadlines</b> \u00b7 ${escapeHtml(label)}\n\nNothing saved yet. Use /save to track one.`;
  }
  return `<b>Deadlines</b> \u00b7 ${escapeHtml(label)} \u00b7 ${count} item${count === 1 ? '' : 's'}`;
}

/**
 * Reminder text used by /cron/send-reminders. Kept terse — it's a push.
 */
export function reminderCard(
  opp: { title: string; format: string; grade_min: number; grade_max: number },
  type: '7d' | '3d' | '1d',
  daysLeft: number,
): string {
  const tone =
    type === '1d' ? 'tomorrow' : type === '3d' ? 'in 3 days' : 'in 7 days';
  return joinBlocks([
    `<b>${escapeHtml(opp.title)}</b>`,
    `Deadline ${tone}. ${daysLeft} day${daysLeft === 1 ? '' : 's'} left.`,
    `<b>Format:</b> ${escapeHtml(opp.format)} \u00b7 <b>Grades:</b> ${opp.grade_min}\u2013${opp.grade_max}`,
  ]);
}

/**
 * Welcome line for the very first /start (locale picker comes next).
 */
export function welcomeMessage(user: TelegramUser | null): string {
  const firstName = user?.firstName ? escapeHtml(user.firstName) : 'there';
  return joinBlocks([
    `<b>Mentoria Hub</b>`,
    `Hi ${firstName}. Two minutes of setup, then relevant opportunities land here.`,
    `Pick a language.`,
  ]);
}

/**
 * Profile summary used by /settings. Keeps the language neutral.
 */
export function profileSummary(user: TelegramUser): string {
  const grade = user.grade !== null ? String(user.grade) : 'not set';
  const interests = user.interests.length > 0 ? user.interests.join(', ') : 'not set';
  const formatPref = user.formatPref ?? 'not set';
  return joinBlocks([
    `<b>Settings</b>`,
    `Locale: ${escapeHtml(user.locale)}`,
    `Grade: ${escapeHtml(grade)}`,
    `Interests: ${escapeHtml(interests)}`,
    `Format: ${escapeHtml(formatPref)}`,
    `Timezone: ${escapeHtml(user.timezone)}`,
    `Reminders: ${user.reminderOffsets.join(', ')} days before`,
  ]);
}
