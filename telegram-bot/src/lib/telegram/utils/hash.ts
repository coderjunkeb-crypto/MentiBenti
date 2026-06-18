/**
 * Mentoria Hub · Telegram Bot — hash helpers
 *
 * Two algorithms:
 * - sha256(chatId)[:8]    — stable opaque id for logging without PII
 * - hmacSha256(key, msg)  — for WebAppData init-data validation
 *                          (consumed by the mini-app worker; this helper
 *                           is colocated here because it shares the same
 *                           bot token).
 */
import { createHmac, createHash } from 'node:crypto';

/**
 * SHA-256 of an arbitrary string. Returns lowercase hex.
 */
export function sha256(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

/**
 * SHA-256 truncated to 8 hex chars (32 bits). Used as the chat_id_hash
 * column value — enough to identify a user for funnel analytics, never
 * enough to reverse the chat_id.
 */
export function shortChatHash(chatId: number | bigint | string): string {
  return sha256(String(chatId)).slice(0, 8);
}

/**
 * HMAC-SHA256, hex-encoded.
 * Used by the mini-app worker to validate Telegram WebApp init data:
 *   secretKey = HMAC-SHA256(botToken, "WebAppData")
 *   hash      = HMAC-SHA256(secretKey, dataCheckString)
 * Both calls live here so the algorithm is the single source of truth.
 */
export function hmacSha256(key: string | Buffer, message: string): string {
  return createHmac('sha256', key).update(message, 'utf8').digest('hex');
}

/**
 * HMAC-SHA256, raw bytes (Buffer). Needed when the secret_key itself
 * is fed into a follow-up HMAC.
 */
export function hmacSha256Raw(key: string | Buffer, message: string): Buffer {
  return createHmac('sha256', key).update(message, 'utf8').digest();
}
