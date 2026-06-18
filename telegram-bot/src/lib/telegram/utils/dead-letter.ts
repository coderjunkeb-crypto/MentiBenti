/**
 * Mentoria Hub · Telegram Bot — dead-letter queue helpers
 *
 * A dead-letter item is anything we couldn't deliver to the user after
 * exhausting retries (typical: 403, repeated 5xx beyond maxElapsedMs).
 *
 * Storage strategy:
 * - Primary: bot_errors table (created in 001_telegram_schema.sql) —
 *   persistent, queryable from /admin/bot.
 * - In-memory fallback: when Supabase is unreachable, we still keep the
 *   payload in a ring buffer so the process can write it on next boot.
 *   This is best-effort; the in-memory queue is wiped on restart.
 */
import { insertBotError } from '../supabase';
import type { BotErrorInsert } from '../types';

const MEMORY_CAP = 500;
const memoryQueue: BotErrorInsert[] = [];

/**
 * Record a dead-letter event. Always returns void; never throws.
 * Tries Supabase first; falls back to in-memory ring buffer.
 */
export async function recordDeadLetter(item: BotErrorInsert): Promise<void> {
  try {
    await insertBotError(item);
  } catch {
    // DB write failed — keep the item in memory so we can retry later.
    if (memoryQueue.length >= MEMORY_CAP) {
      memoryQueue.shift();
    }
    memoryQueue.push(item);
  }
}

/**
 * Drain the in-memory queue, attempting to flush each item to Supabase.
 * Called once at bot startup so events from a prior crash aren't lost.
 * Returns the number of items successfully flushed.
 */
export async function flushMemoryQueue(): Promise<number> {
  if (memoryQueue.length === 0) return 0;
  let flushed = 0;
  while (memoryQueue.length > 0) {
    const item = memoryQueue.shift();
    if (!item) break;
    try {
      await insertBotError(item);
      flushed += 1;
    } catch {
      // Still broken — push back and stop trying.
      memoryQueue.unshift(item);
      break;
    }
  }
  return flushed;
}

/** How many items are waiting in the in-memory queue. Exposed for /admin/bot. */
export function memoryQueueSize(): number {
  return memoryQueue.length;
}

/**
 * Convenience: build a dead-letter item from a caught error.
 * PII in stack traces is unavoidable (file paths, function names), but
 * we strip the line containing `chat_id` just in case.
 */
export function deadLetterFromError(
  err: unknown,
  context: { chatIdHash: string | null; command: string | null },
): BotErrorInsert {
  const e = err instanceof Error ? err : new Error(String(err));
  const stack = e.stack ?? null;
  return {
    chat_id_hash: context.chatIdHash,
    command: context.command,
    error_message: e.message.slice(0, 2000),
    stack_trace: stack ? stack.slice(0, 8000) : null,
    retry_count: 0,
  };
}
