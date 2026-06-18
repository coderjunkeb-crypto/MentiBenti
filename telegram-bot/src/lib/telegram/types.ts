/**
 * Mentoria Hub · Telegram Bot — shared domain types
 *
 * Shape mirrors what the schema worker created in
 *   001_telegram_schema.sql (telegram_users, bot_reminders, bot_events, bot_errors)
 * plus the friend-owned tables we only read from
 *   opportunities (slug, title, category, direction, format, deadline,
 *                  grade_min, grade_max, description, apply_url).
 *
 * Conventions:
 * - snake_case for DB columns (matches Postgres)
 * - camelCase for TS properties
 * - ISO 8601 strings for timestamps crossing the wire
 */

// ---------- DB row types (subset of the columns the bot actually touches) ----------

export type Locale = 'en' | 'ru' | 'kz';
export type Format = 'online' | 'offline' | 'hybrid';
export type OnboardingState =
  | 'new'
  | 'awaiting_grade'
  | 'awaiting_interests'
  | 'awaiting_format'
  | 'completed'
  | 'blocked';

export interface TelegramUserRow {
  id: string;
  chat_id: number;
  user_id: string | null;
  username: string | null;
  first_name: string | null;
  locale: Locale;
  grade: number | null;
  interests: string[];
  format_pref: Format | null;
  goals: string | null;
  timezone: string;
  reminder_offsets: number[];
  onboarding_state: OnboardingState;
  is_admin: boolean;
  is_active: boolean;
  last_seen_at: string;
  created_at: string;
}

export interface OpportunityRow {
  id: string;
  slug: string;
  title: string;
  category: string;
  direction: string; // comma-separated tags: 'stem,math' or single 'cs'
  format: Format;
  deadline: string; // ISO date or date string
  grade_min: number;
  grade_max: number;
  description: string;
  apply_url: string;
}

// ---------- Domain types (camelCase, what the rest of the code touches) ----------

export interface TelegramUser {
  id: string;
  chatId: number;
  userId: string | null;
  username: string | null;
  firstName: string | null;
  locale: Locale;
  grade: number | null;
  interests: string[];
  formatPref: Format | null;
  goals: string | null;
  timezone: string;
  reminderOffsets: number[];
  onboardingState: OnboardingState;
  isAdmin: boolean;
  isActive: boolean;
  lastSeenAt: string;
  createdAt: string;
}

export interface Opportunity {
  id: string;
  slug: string;
  title: string;
  category: string;
  direction: string;
  format: Format;
  deadline: string;
  gradeMin: number;
  gradeMax: number;
  description: string;
  applyUrl: string;
}

export interface ReminderRow {
  id: string;
  telegram_user_id: string;
  opportunity_id: string;
  remind_at: string;
  reminder_type: '7d' | '3d' | '1d' | 'digest' | 'new_opp';
  sent_at: string | null;
  retry_count: number;
  last_error: string | null;
  created_at: string;
}

// ---------- Conversions ----------

export function rowToUser(row: TelegramUserRow): TelegramUser {
  return {
    id: row.id,
    chatId: row.chat_id,
    userId: row.user_id,
    username: row.username,
    firstName: row.first_name,
    locale: row.locale,
    grade: row.grade,
    interests: row.interests ?? [],
    formatPref: row.format_pref,
    goals: row.goals,
    timezone: row.timezone,
    reminderOffsets: row.reminder_offsets ?? [7, 3, 1],
    onboardingState: row.onboarding_state,
    isAdmin: row.is_admin,
    isActive: row.is_active,
    lastSeenAt: row.last_seen_at,
    createdAt: row.created_at,
  };
}

export function rowToOpportunity(row: OpportunityRow): Opportunity {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    category: row.category,
    direction: row.direction,
    format: row.format,
    deadline: row.deadline,
    gradeMin: row.grade_min,
    gradeMax: row.grade_max,
    description: row.description,
    applyUrl: row.apply_url,
  };
}

// ---------- BotEvent / BotError payloads (written by middleware) ----------

export interface BotEventInsert {
  chat_id_hash: string;
  command: string | null;
  intent: string | null;
  payload: Record<string, unknown> | null;
  response_time_ms: number | null;
  error_code: string | null;
}

export interface BotErrorInsert {
  chat_id_hash: string | null;
  command: string | null;
  error_message: string;
  stack_trace: string | null;
  retry_count: number;
}
