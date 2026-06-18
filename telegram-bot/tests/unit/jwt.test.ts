// tests/unit/jwt.test.ts
//
// HS256 JWT sign/verify roundtrip using Web Crypto. Edge-safe.

import { describe, expect, it } from 'vitest';
import { signSession, verifySession } from '../../src/lib/telegram/mini-app/jwt';

const SECRET = 'a-very-secret-string-for-tests-32+chars';

describe('signSession / verifySession', () => {
  it('roundtrips valid claims', async () => {
    const token = await signSession(
      {
        sub: 'tg:279058397',
        chat_id: 279058397,
        telegram_user_id: 'b3a1c2e4-5678-90ab-cdef-1234567890ab',
        profile_id: null,
        auth_date: 1_700_000_000,
      },
      SECRET,
      { expiresInSeconds: 3600 },
    );
    const claims = await verifySession(token, SECRET);
    expect(claims).not.toBeNull();
    expect(claims?.chat_id).toBe(279058397);
    expect(claims?.sub).toBe('tg:279058397');
    expect(claims?.auth_date).toBe(1_700_000_000);
    expect(claims?.telegram_user_id).toBe(
      'b3a1c2e4-5678-90ab-cdef-1234567890ab',
    );
  });

  it('rejects with wrong secret', async () => {
    const token = await signSession(
      {
        sub: 'tg:1',
        chat_id: 1,
        telegram_user_id: null,
        profile_id: null,
        auth_date: 1_700_000_000,
      },
      SECRET,
    );
    const claims = await verifySession(token, 'a-different-secret-string');
    expect(claims).toBeNull();
  });

  it('rejects malformed token', async () => {
    const claims = await verifySession('not.a.jwt', SECRET);
    expect(claims).toBeNull();
  });

  it('rejects expired token', async () => {
    const token = await signSession(
      {
        sub: 'tg:1',
        chat_id: 1,
        telegram_user_id: null,
        profile_id: null,
        auth_date: 1_700_000_000,
      },
      SECRET,
      { expiresInSeconds: -10 }, // already expired
    );
    const claims = await verifySession(token, SECRET);
    expect(claims).toBeNull();
  });
});
