// src/lib/telegram/mini-app/validate-init-data.ts
//
// Telegram Mini App initData validation.
//
// Per https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
// the algorithm is a TWO-STEP HMAC-SHA256:
//
//   1. secret_key = HMAC-SHA256(bot_token, "WebAppData")
//   2. computed_hash = HMAC-SHA256(data_check_string, secret_key)
//
// data_check_string is built by:
//   - parsing initData as URL-encoded key=value pairs
//   - dropping the `hash` field
//   - sorting the remaining pairs by key (lexicographic)
//   - joining them as `key=value` with `\n` between entries
//
// The computed hash must equal the `hash` field from initData byte-for-byte.
// After the hash matches, we additionally check auth_date freshness to reject
// replay attacks.
//
// This module uses Web Crypto (crypto.subtle) so it works in:
//   - Edge runtime (Next.js)
//   - Node 18+ test runner
//   - Vitest (jsdom or node environment)
//
// Plain Node `crypto.createHmac` is intentionally NOT used here — that would
// force callers to stay on the Node runtime and break Edge deployments.

export interface TelegramWebAppUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
  photo_url?: string;
}

export interface ValidatedInitData {
  auth_date: number;
  auth_date_iso: string;
  user?: TelegramWebAppUser;
  start_param?: string;
  chat_type?: string;
  chat_instance?: string;
  query_id?: string;
  raw: Record<string, string>;
}

export interface ValidateOptions {
  /**
   * Maximum age in seconds since auth_date. Default 300 (5 min) per
   * Telegram's recommended window. Pass `0` to disable expiry check.
   */
  maxAgeSeconds?: number;
  /**
   * Optional clock skew tolerance applied to both directions, in seconds.
   * Useful when the host clock is slightly out of sync with the user's
   * device. Default 30s.
   */
  clockSkewSeconds?: number;
}

const encoder = new TextEncoder();

function getSubtle(): SubtleCrypto {
  // globalThis.crypto.subtle is available in Edge, Node 18+, and browsers.
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('crypto.subtle is unavailable in this runtime');
  }
  return subtle;
}

async function importHmacKey(rawKey: ArrayBuffer): Promise<CryptoKey> {
  return getSubtle().importKey(
    'raw',
    rawKey,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
}

async function hmacSha256(keyBytes: ArrayBuffer, data: string): Promise<ArrayBuffer> {
  const cryptoKey = await importHmacKey(keyBytes);
  return getSubtle().sign('HMAC', cryptoKey, encoder.encode(data));
}

function bytesToHex(bytes: ArrayBuffer): string {
  const view = new Uint8Array(bytes);
  let out = '';
  for (let i = 0; i < view.length; i++) {
    const byte = view[i];
    if (byte === undefined) continue;
    out += byte.toString(16).padStart(2, '0');
  }
  return out;
}

function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Build the data-check-string per Telegram spec.
 *
 * - All key=value pairs except `hash`
 * - Sorted by key (lexicographic)
 * - Joined by `\n`
 *
 * Exported so callers (and tests) can reproduce the exact bytes Telegram
 * would have signed.
 */
export function buildDataCheckString(
  params: URLSearchParams | Record<string, string>,
): string {
  let entries: [string, string][];
  if (params instanceof URLSearchParams) {
    entries = [];
    for (const [k, v] of params.entries()) {
      if (k === 'hash') continue;
      entries.push([k, v]);
    }
  } else {
    entries = Object.entries(params).filter(([k]) => k !== 'hash');
  }
  entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return entries.map(([k, v]) => `${k}=${v}`).join('\n');
}

/**
 * Validate Telegram Mini App initData using the official two-step HMAC-SHA256
 * algorithm. Returns parsed fields on success, `null` on any failure.
 *
 * Failure modes:
 *   - missing or empty `hash`
 *   - hash mismatch (wrong bot token or tampered initData)
 *   - missing or non-numeric auth_date
 *   - auth_date older than maxAgeSeconds
 *   - any thrown exception (malformed JSON in `user`, etc.)
 */
export async function validateInitData(
  initData: string,
  botToken: string,
  options: ValidateOptions = {},
): Promise<ValidatedInitData | null> {
  try {
    if (!initData || !botToken) return null;

    const params = new URLSearchParams(initData);
    const receivedHash = params.get('hash');
    if (!receivedHash) return null;
    params.delete('hash');

    const dataCheckString = buildDataCheckString(params);

    // Step 1: secret_key = HMAC-SHA256(bot_token, "WebAppData")
    const secretKeyBytes = await hmacSha256(
      // We pass the bot token as raw bytes (already encoded by TextEncoder).
      // Web Crypto requires ArrayBuffer; cast through unknown to bypass the
      // ArrayBufferLike vs ArrayBuffer strictness in newer TS lib versions.
      encoder.encode(botToken).buffer as ArrayBuffer,
      'WebAppData',
    );

    // Step 2: computed_hash = HMAC-SHA256(data_check_string, secret_key)
    const computedHashBytes = await hmacSha256(secretKeyBytes, dataCheckString);
    const computedHash = bytesToHex(computedHashBytes);

    if (!constantTimeEqualHex(computedHash, receivedHash)) {
      return null;
    }

    const authDateRaw = params.get('auth_date');
    if (!authDateRaw) return null;
    const authDate = parseInt(authDateRaw, 10);
    if (!Number.isFinite(authDate)) return null;

    const maxAge = options.maxAgeSeconds ?? 300;
    if (maxAge > 0) {
      const skew = options.clockSkewSeconds ?? 30;
      const nowSeconds = Date.now() / 1000;
      if (nowSeconds - authDate > maxAge + skew) return null;
      // Reject far-future dates too (clock skew the other way).
      if (authDate - nowSeconds > 86400 + skew) return null;
    }

    const raw: Record<string, string> = {};
    for (const [k, v] of params.entries()) {
      raw[k] = v;
    }

    const result: ValidatedInitData = {
      auth_date: authDate,
      auth_date_iso: new Date(authDate * 1000).toISOString(),
      raw,
    };

    const userJson = params.get('user');
    if (userJson) {
      try {
        result.user = JSON.parse(userJson) as TelegramWebAppUser;
      } catch {
        return null;
      }
    }

    const startParam = params.get('start_param');
    if (startParam) result.start_param = startParam;
    const chatType = params.get('chat_type');
    if (chatType) result.chat_type = chatType;
    const chatInstance = params.get('chat_instance');
    if (chatInstance) result.chat_instance = chatInstance;
    const queryId = params.get('query_id');
    if (queryId) result.query_id = queryId;

    return result;
  } catch {
    return null;
  }
}
