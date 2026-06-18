// src/app/api/webapp/session/route.ts
//
// Returns the current Mini App session, derived from the httpOnly JWT cookie.
//
// Runtime: edge (same as auth). No Node-only deps.

import type { NextRequest } from 'next/server';
import { verifySession } from '@/lib/telegram/mini-app/jwt';

export const runtime = 'edge';

const COOKIE_NAME = 'mh_session';

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...(init.headers ?? {}),
    },
  });
}

function readCookie(req: NextRequest, name: string): string | null {
  const raw = req.headers.get('cookie');
  if (!raw) return null;
  for (const part of raw.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) return rest.join('=');
  }
  return null;
}

export async function GET(req: NextRequest): Promise<Response> {
  const secret = process.env.MINIAPP_JWT_SECRET;
  if (!secret) {
    return jsonResponse({ ok: false, error: 'server misconfigured' }, { status: 500 });
  }

  const token = readCookie(req, COOKIE_NAME);
  if (!token) {
    return jsonResponse({ ok: false, error: 'no session' }, { status: 401 });
  }

  const claims = await verifySession(token, secret);
  if (!claims) {
    return jsonResponse({ ok: false, error: 'session expired or invalid' }, { status: 401 });
  }

  return jsonResponse({
    ok: true,
    chat_id: claims.chat_id,
    telegram_user_id: claims.telegram_user_id,
    profile_id: claims.profile_id,
    auth_date: claims.auth_date,
    expires_at: claims.exp,
  });
}
