// tests/unit/validate-init-data.test.ts
//
// Unit tests for src/lib/telegram/mini-app/validate-init-data.ts
//
// We compute expected hashes with the Node `crypto` module (used only inside
// tests) and then call validateInitData (which uses Web Crypto in production)
// to confirm the algorithm produces matching output for the same inputs.

import { describe, expect, it } from 'vitest';
import { createHmac } from 'node:crypto';
import {
  buildDataCheckString,
  validateInitData,
  type ValidatedInitData,
} from '../../src/lib/telegram/mini-app/validate-init-data';

const TEST_BOT_TOKEN = '5768337691:AAG8IQaaXebHQvgtKDxm4O4a6n8d6Y1J3FQ';
const ALTERNATE_TOKEN = '9999999999:BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB';

function hmacSha256Raw(data: string, key: Buffer): Buffer {
  return createHmac('sha256', key).update(data, 'utf8').digest();
}

function makeInitData(
  fields: Record<string, string>,
  botToken: string = TEST_BOT_TOKEN,
): string {
  const entries = Object.entries(fields).map(([k, v]) => [k, v] as [string, string]);
  entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const dataCheckString = entries.map(([k, v]) => `${k}=${v}`).join('\n');
  // secret_key = HMAC-SHA256(bot_token_bytes, "WebAppData_bytes") — RAW 32 bytes.
  const secretKey = hmacSha256Raw('WebAppData', Buffer.from(botToken, 'utf8'));
  // computed_hash = HMAC-SHA256(data_check_string_bytes, secret_key_bytes) — RAW 32 bytes,
  // hex-encoded for transport.
  const hash = hmacSha256Raw(dataCheckString, secretKey).toString('hex');
  return new URLSearchParams({ ...Object.fromEntries(entries), hash }).toString();
}

const NOW = 1_700_000_000; // fixed "now" — 2023-11-14T22:13:20Z

const sampleUser = {
  id: 279058397,
  first_name: 'Vladislav',
  last_name: 'Kibenko',
  username: 'vdkfrost',
  language_code: 'ru',
};

const baseFields = () => ({
  auth_date: String(NOW),
  chat_instance: '-1234567890',
  chat_type: 'private',
  query_id: 'AAHdF6IQAAAAAN0XohDhrOrc',
  user: JSON.stringify(sampleUser),
});

describe('validateInitData', () => {
  it('accepts a properly signed initData and returns parsed fields', async () => {
    const initData = makeInitData(baseFields());
    const result = await validateInitData(initData, TEST_BOT_TOKEN, {
      maxAgeSeconds: 0, // disable expiry for this case
    });
    expect(result).not.toBeNull();
    expect(result?.auth_date).toBe(NOW);
    expect(result?.user?.id).toBe(279058397);
    expect(result?.user?.first_name).toBe('Vladislav');
    expect(result?.user?.username).toBe('vdkfrost');
    expect(result?.chat_type).toBe('private');
    expect(result?.chat_instance).toBe('-1234567890');
    expect(result?.query_id).toBe('AAHdF6IQAAAAAN0XohDhrOrc');
    expect(result?.raw.user).toBe(JSON.stringify(sampleUser));
  });

  it('rejects when hash is missing', async () => {
    const fields = baseFields();
    const params = new URLSearchParams(fields);
    // no `hash` field at all
    const result = await validateInitData(params.toString(), TEST_BOT_TOKEN);
    expect(result).toBeNull();
  });

  it('rejects when hash is wrong (tampered initData)', async () => {
    const initData = makeInitData(baseFields());
    // flip the last hex char of the hash
    const tampered = initData.replace(/hash=([0-9a-f]+)/, (_match, hash) => {
      const last = hash.slice(-1) === '0' ? '1' : '0';
      return `hash=${hash.slice(0, -1)}${last}`;
    });
    const result = await validateInitData(tampered, TEST_BOT_TOKEN);
    expect(result).toBeNull();
  });

  it('rejects when bot token is wrong (wrong secret_key)', async () => {
    const initData = makeInitData(baseFields(), TEST_BOT_TOKEN);
    const result = await validateInitData(initData, ALTERNATE_TOKEN);
    expect(result).toBeNull();
  });

  it('rejects expired auth_date (older than maxAgeSeconds)', async () => {
    const oldSeconds = NOW - 600; // 10 minutes old
    const fields = { ...baseFields(), auth_date: String(oldSeconds) };
    const initData = makeInitData(fields);
    const result = await validateInitData(initData, TEST_BOT_TOKEN, {
      maxAgeSeconds: 300,
    });
    expect(result).toBeNull();
  });

  it('accepts recent auth_date within maxAgeSeconds + clock skew', async () => {
    // auth_date = NOW - 320s, maxAge 300s + skew 60s = 360s window. Should accept.
    const realNow = Math.floor(Date.now() / 1000);
    const recent = realNow - 320;
    const fields = { ...baseFields(), auth_date: String(recent) };
    const initData = makeInitData(fields);
    const result = await validateInitData(initData, TEST_BOT_TOKEN, {
      maxAgeSeconds: 300,
      clockSkewSeconds: 60,
    });
    expect(result).not.toBeNull();
  });

  it('rejects malformed user JSON', async () => {
    const fields = { ...baseFields(), user: '{not json' };
    const initData = makeInitData(fields);
    const result = await validateInitData(initData, TEST_BOT_TOKEN, {
      maxAgeSeconds: 0,
    });
    expect(result).toBeNull();
  });

  it('rejects missing auth_date', async () => {
    const fields = baseFields();
    delete (fields as Record<string, string>).auth_date;
    const initData = makeInitData(fields);
    const result = await validateInitData(initData, TEST_BOT_TOKEN, {
      maxAgeSeconds: 0,
    });
    expect(result).toBeNull();
  });

  it('preserves start_param when present', async () => {
    const fields = { ...baseFields(), start_param: 'save:abc-123' };
    const initData = makeInitData(fields);
    const result = await validateInitData(initData, TEST_BOT_TOKEN, {
      maxAgeSeconds: 0,
    });
    expect(result?.start_param).toBe('save:abc-123');
  });

  it('rejects initData with empty string', async () => {
    const result = await validateInitData('', TEST_BOT_TOKEN);
    expect(result).toBeNull();
  });

  it('rejects when bot token is empty', async () => {
    const initData = makeInitData(baseFields());
    const result = await validateInitData(initData, '');
    expect(result).toBeNull();
  });

  it('rejects far-future auth_date (clock skew the other way)', async () => {
    const fields = { ...baseFields(), auth_date: String(NOW + 86400 * 7) };
    const initData = makeInitData(fields);
    const result = await validateInitData(initData, TEST_BOT_TOKEN, {
      maxAgeSeconds: 300,
    });
    expect(result).toBeNull();
  });
});

describe('buildDataCheckString', () => {
  it('sorts keys lexicographically and excludes hash', () => {
    const out = buildDataCheckString({
      b: '2',
      a: '1',
      hash: 'should-be-dropped',
      c: '3',
    });
    expect(out).toBe('a=1\nb=2\nc=3');
  });

  it('accepts URLSearchParams input', () => {
    const params = new URLSearchParams('b=2&a=1&hash=dropped&c=3');
    expect(buildDataCheckString(params)).toBe('a=1\nb=2\nc=3');
  });

  it('returns empty string when only hash is given', () => {
    expect(buildDataCheckString({ hash: 'x' })).toBe('');
  });
});
