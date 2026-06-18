/**
 * Mentoria Hub · Telegram Bot — Supabase client helpers
 *
 * The bot uses the SERVICE_ROLE key — never the anon key — because every table
 * in the bot schema has RLS enabled and locked down. Service role bypasses RLS
 * (per design.md §2 / 002_telegram_rls.sql).
 *
 * This module is the only place that knows the Supabase URL and key.
 * Middleware, commands, and utils import `getSupabase()` from here.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { loadEnv } from './config';
import type {
  BotErrorInsert,
  BotEventInsert,
  ReminderRow,
  TelegramUserRow,
  OpportunityRow,
} from './types';

let cached: SupabaseClient | null = null;

/**
 * Returns a process-wide Supabase client configured with the service role.
 * Lazy: env is only parsed on first call so test boots without a real DB
 * are possible as long as no command actually touches the DB.
 */
export function getSupabase(): SupabaseClient {
  if (cached) return cached;
  const env = loadEnv();
  cached = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      headers: { 'x-client': 'mentoria-bot' },
    },
  });
  return cached;
}

/** Reset memoized client (for tests). */
export function resetSupabaseClient(): void {
  cached = null;
}

// ---------- Typed read helpers used by middleware + commands ----------

/**
 * Fetch a single telegram_users row by chat_id, or null if not present.
 * Used by load-user middleware on every incoming update.
 */
export async function getUserByChatId(
  chatId: number,
): Promise<TelegramUserRow | null> {
  const { data, error } = await getSupabase()
    .from('telegram_users')
    .select('*')
    .eq('chat_id', chatId)
    .maybeSingle();

  if (error) {
    throw new Error(`getUserByChatId failed for ${chatId}: ${error.message}`);
  }
  return (data as TelegramUserRow | null) ?? null;
}

/**
 * Upsert a telegram_users row by chat_id. Used on first contact.
 * The conflict target is chat_id (per 001_telegram_schema.sql).
 */
export async function upsertUserByChatId(
  chatId: number,
  patch: Partial<TelegramUserRow>,
): Promise<TelegramUserRow> {
  const { data, error } = await getSupabase()
    .from('telegram_users')
    .upsert({ chat_id: chatId, ...patch }, { onConflict: 'chat_id' })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(
      `upsertUserByChatId failed for ${chatId}: ${error?.message ?? 'no data'}`,
    );
  }
  return data as TelegramUserRow;
}

/**
 * Fetch active opportunities. Caller controls limit / filters.
 * Returns camelCase `Opportunity` records via rowToOpportunity (caller's choice).
 */
export async function getActiveOpportunities(
  options: { limit?: number; category?: string } = {},
): Promise<OpportunityRow[]> {
  let query = getSupabase()
    .from('opportunities')
    .select('*')
    .order('deadline', { ascending: true });

  if (options.category) query = query.eq('category', options.category);
  if (options.limit) query = query.limit(options.limit);

  const { data, error } = await query;
  if (error) {
    throw new Error(`getActiveOpportunities failed: ${error.message}`);
  }
  return (data ?? []) as OpportunityRow[];
}

export async function getOpportunityById(
  id: string,
): Promise<OpportunityRow | null> {
  const { data, error } = await getSupabase()
    .from('opportunities')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) {
    throw new Error(`getOpportunityById failed: ${error.message}`);
  }
  return (data as OpportunityRow | null) ?? null;
}

/**
 * Insert a bot_events row. Errors are swallowed (logging must never
 * crash the bot — the middleware is fire-and-forget on the hot path).
 */
export async function insertBotEvent(event: BotEventInsert): Promise<void> {
  try {
    const { error } = await getSupabase().from('bot_events').insert(event);
    if (error) {
      // eslint-disable-next-line no-console
      console.error(JSON.stringify({ level: 'error', msg: 'insertBotEvent', err: error.message }));
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error(JSON.stringify({ level: 'error', msg: 'insertBotEvent threw', err: String(err) }));
  }
}

/**
 * Insert a bot_errors row. Same swallow-and-log behavior.
 */
export async function insertBotError(error: BotErrorInsert): Promise<void> {
  try {
    const { error: dbErr } = await getSupabase().from('bot_errors').insert(error);
    if (dbErr) {
      // eslint-disable-next-line no-console
      console.error(JSON.stringify({ level: 'error', msg: 'insertBotError', err: dbErr.message }));
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error(JSON.stringify({ level: 'error', msg: 'insertBotError threw', err: String(err) }));
  }
}

/**
 * Insert a bot_reminders row. Returns the inserted row.
 * Used by /save to schedule 7d/3d/1d reminders.
 */
export async function insertReminder(
  row: Omit<ReminderRow, 'id' | 'created_at' | 'sent_at' | 'retry_count' | 'last_error'>,
): Promise<ReminderRow> {
  const { data, error } = await getSupabase()
    .from('bot_reminders')
    .insert({
      ...row,
      sent_at: null,
      retry_count: 0,
      last_error: null,
    })
    .select('*')
    .single();
  if (error || !data) {
    throw new Error(`insertReminder failed: ${error?.message ?? 'no data'}`);
  }
  return data as ReminderRow;
}

/**
 * Fetch reminders for a user (used by /deadlines).
 * Joins opportunities so the consumer gets denormalized data.
 */
export async function getUserReminders(
  telegramUserId: string,
): Promise<Array<ReminderRow & { opportunities: OpportunityRow }>> {
  const { data, error } = await getSupabase()
    .from('bot_reminders')
    .select('*, opportunities!inner(*)')
    .eq('telegram_user_id', telegramUserId)
    .is('sent_at', null)
    .order('remind_at', { ascending: true });
  if (error) {
    throw new Error(`getUserReminders failed: ${error.message}`);
  }
  return (data ?? []) as Array<ReminderRow & { opportunities: OpportunityRow }>;
}
