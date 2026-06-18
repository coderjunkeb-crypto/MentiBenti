/**
 * Mentoria Hub · Telegram Bot — Asia/Almaty timezone helpers
 *
 * KZ abolished DST in 2024 — Asia/Almaty is now a fixed UTC+5 offset.
 * The bot stores user.timezone as a string (per 001 schema) and renders
 * deadlines in that zone. We default to Asia/Almaty.
 */
const DEFAULT_TZ = 'Asia/Almaty';
const ALMATY_OFFSET_HOURS = 5;

export const ALMATY_TIMEZONE = DEFAULT_TZ;

/**
 * Number of full days from `from` to `to` (positive = future).
 * Uses raw UTC ms — no DST adjustment needed because the absolute
 * distance in days is timezone-agnostic.
 */
export function daysBetween(from: Date, to: Date): number {
  const ms = to.getTime() - from.getTime();
  return Math.floor(ms / 86_400_000);
}

/**
 * Convert a Date (UTC instant) to an ISO-8601 string with a +05:00 offset.
 * `2026-06-17T13:00:00+05:00` — the same wall-clock Asia/Almaty would show.
 *
 * Since KZ is a fixed UTC+5, we just shift the Date by 5 hours and strip Z.
 */
export function toAlmatyIso(d: Date): string {
  // d.getTime() is UTC ms. Add 5h, take wall components in UTC, format.
  const shifted = new Date(d.getTime() + ALMATY_OFFSET_HOURS * 3_600_000);
  const yyyy = shifted.getUTCFullYear();
  const mm = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(shifted.getUTCDate()).padStart(2, '0');
  const hh = String(shifted.getUTCHours()).padStart(2, '0');
  const mi = String(shifted.getUTCMinutes()).padStart(2, '0');
  const ss = String(shifted.getUTCSeconds()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}+05:00`;
}

/**
 * Render a Date in a user-friendly Almaty-local form, e.g. "17 Jun 2026, 18:00".
 * Used for /deadlines listings and reminder copy.
 */
export function formatAlmaty(d: Date): string {
  const shifted = new Date(d.getTime() + ALMATY_OFFSET_HOURS * 3_600_000);
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  const day = shifted.getUTCDate();
  const mon = months[shifted.getUTCMonth()] ?? '???';
  const year = shifted.getUTCFullYear();
  const hh = String(shifted.getUTCHours()).padStart(2, '0');
  const mi = String(shifted.getUTCMinutes()).padStart(2, '0');
  return `${day} ${mon} ${year}, ${hh}:${mi}`;
}

/**
 * Days left until an ISO date string (e.g. opportunities.deadline).
 * Returns a non-negative integer, or 0 if the deadline is past.
 */
export function daysUntil(isoDate: string, now: Date = new Date()): number {
  const target = new Date(isoDate);
  if (Number.isNaN(target.getTime())) return 0;
  const diff = daysBetween(now, target);
  return diff < 0 ? 0 : diff;
}

/**
 * Compute remind_at for a deadline + offset (in days).
 * Returns a Date in UTC (Postgres timestamptz stores it correctly).
 */
export function remindAtFor(deadlineIso: string, daysBefore: number): Date {
  const deadline = new Date(deadlineIso);
  if (Number.isNaN(deadline.getTime())) {
    throw new Error(`remindAtFor: invalid deadline "${deadlineIso}"`);
  }
  return new Date(deadline.getTime() - daysBefore * 86_400_000);
}

/**
 * Resolve a user's timezone string. Defaults to Asia/Almaty when the
 * value is missing or unrecognized — the bot must not crash on a typo.
 */
export function resolveTimezone(tz: string | null | undefined): string {
  if (!tz) return DEFAULT_TZ;
  const trimmed = tz.trim();
  if (trimmed.length === 0) return DEFAULT_TZ;
  // We don't do a full IANA validation (would need a tz database).
  // Accept the strings we actually write (Asia/Almaty, Asia/Qyzylorda,
  // UTC, or any "UTC±N" offset). Everything else falls back to default.
  if (trimmed === 'UTC' || trimmed.startsWith('Asia/')) return trimmed;
  if (/^UTC[+-]\d{1,2}$/.test(trimmed)) return trimmed;
  return DEFAULT_TZ;
}
