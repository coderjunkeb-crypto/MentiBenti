/**
 * Mentoria Hub · Telegram Bot — exponential backoff with 429 respect
 *
 * Wraps any async function (typically a grammY API call) with:
 * - 429: pause for `retry_after` seconds (Telegram's hint) + small jitter
 * - 5xx: exponential backoff (1s, 2s, 4s, ...) + jitter, capped at 30s
 * - 403: unrecoverable (user blocked bot, chat deleted) — call onUnrecoverable,
 *        then throw. Caller is expected to mark the user inactive.
 * - everything else: re-throw immediately, do not retry
 */
import { GrammyError, HttpError } from 'grammy';

export interface RetryOptions {
  maxRetries?: number;
  /** Total wall-clock cap in ms. After this we give up even if attempts remain. */
  maxElapsedMs?: number;
  /** Called on 403 (or any non-retryable condition) so the caller can mark state. */
  onUnrecoverable?: (err: GrammyError | HttpError | Error) => void;
  /** Override the sleep function for tests. */
  sleepFn?: (ms: number) => Promise<void>;
  /** Inject a clock for tests. */
  now?: () => number;
}

const sleep = (ms: number): Promise<void> =>
  new Promise((r) => setTimeout(r, ms));

/**
 * Run `fn` with retry semantics. Returns the result of the first successful
 * call, or throws the last error after exhausting attempts.
 */
export async function sendWithRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const {
    maxRetries = 3,
    maxElapsedMs = 60_000,
    onUnrecoverable,
    sleepFn = sleep,
    now = Date.now,
  } = options;

  const startedAt = now();
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;

      // 429: respect retry_after
      if (err instanceof GrammyError && err.error_code === 429) {
        const params = err.parameters as { retry_after?: number } | undefined;
        const retryAfter = params?.retry_after ?? 2 ** attempt;
        const waitMs = (retryAfter + 0.1) * 1000;
        if (now() - startedAt + waitMs > maxElapsedMs) {
          throw err; // out of time
        }
        await sleepFn(waitMs);
        continue;
      }

      // 403: unrecoverable — user blocked, chat deleted, etc.
      if (err instanceof GrammyError && err.error_code === 403) {
        onUnrecoverable?.(err);
        throw err;
      }

      // 5xx: server error, exponential backoff + jitter.
      // HttpError in grammY 1.20 has only `error: unknown`; the underlying
      // error may carry a status, but we don't dig. Treat any HttpError as
      // transient and retry.
      if (err instanceof HttpError) {
        const backoff = Math.min(
          30_000,
          2 ** attempt * 1000 + Math.random() * 1000,
        );
        if (now() - startedAt + backoff > maxElapsedMs) {
          throw err;
        }
        await sleepFn(backoff);
        continue;
      }

      // Everything else: do not retry
      throw err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}
