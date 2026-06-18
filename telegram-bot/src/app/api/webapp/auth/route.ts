// src/app/api/webapp/auth/route.ts
//
// Telegram Mini App auth endpoint.
//
// Flow:
//   1. Client POSTs { initData } (raw string from Telegram.WebApp.initData).
//   2. We validate the HMAC against the bot token.
//   3. We look up the telegram_user row by chat_id (so we know if this user
//      has a profile_id).
//   4. We mint an HS256 JWT containing chat_id + telegram_user_id + profile_id.
//   5. We set it as an httpOnly + Secure + SameSite=Strict cookie.
//
// Runtime: edge. No Node-only deps, no `crypto` from `node:crypto`.
// Plain fetch for the Supabase lookup keeps us Edge-safe.

import type { NextRequest } from 'next/server';
import { validateInitData } from '@/lib/telegram/mini-app/validate-init-data';
import { signSession } from '@/lib/telegram/mini-app/jwt';

export const runtime = 'edge';

const COOKIE_NAME = 'mh_session';
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24; // 24h

interface AuthRequestBody {
  initData: string;
}

interface TelegramUserRow {
  id: string;
  chat_id: number;
  user_id: string | null;
  locale: string | null;
  is_admin: boolean | null;
}

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...(init.headers ?? {}),
    },
  });
}

function errorResponse(message: string, status: number): Response {
  return jsonResponse({ ok: false, error: message }, { status });
}

function buildCookie(token: string, isHttps: boolean): string {
  // SameSite=Strict + HttpOnly + (Secure when on https). Local dev over
  // plain http works because we only emit Secure on https.
  const parts = [
    `${COOKIE_NAME}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${COOKIE_MAX_AGE_SECONDS}`,
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

async function lookupTelegramUser(
  chatId: number,
  supabaseUrl: string,
  serviceKey: string,
): Promise<TelegramUserRow | null> {
  const url = new URL('/rest/v1/telegram_users', supabaseUrl);
  url.searchParams.set('select', 'id,chat_id,user_id,locale,is_admin');
  url.searchParams.set('chat_id', `eq.${chatId}`);
  url.searchParams.set('limit', '1');

  const res = await fetch(url.toString(), {
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
    },
    cache: 'no-store',
  });
  if (!res.ok) return null;
  const rows = (await res.json()) as TelegramUserRow[];
  return rows[0] ?? null;
}

export async function POST(req: NextRequest): Promise<Response> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const jwtSecret = process.env.MINIAPP_JWT_SECRET;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!botToken || !jwtSecret || !supabaseUrl || !serviceKey) {
    return errorResponse('server is missing required env vars', 500);
  }

  let body: AuthRequestBody;
  try {
    body = (await req.json()) as AuthRequestBody;
  } catch {
    return errorResponse('invalid JSON body', 400);
  }

  if (typeof body.initData !== 'string' || body.initData.length === 0) {
    return errorResponse('initData is required', 400);
  }

  const validated = await validateInitData(body.initData, botToken, {
    maxAgeSeconds: 300,
  });
  if (!validated?.user) {
    return errorResponse('invalid init data', 401);
  }

  let tgUser: TelegramUserRow | null = null;
  try {
    tgUser = await lookupTelegramUser(validated.user.id, supabaseUrl, serviceKey);
  } catch (err) {
    // Don't leak the underlying error to the client. Log on server only.
    console.error('[webapp/auth] supabase lookup failed', {
      err: (err as Error).message,
    });
    return errorResponse('internal lookup error', 503);
  }

  const claims = {
    sub: `tg:${validated.user.id}`,
    chat_id: validated.user.id,
    telegram_user_id: tgUser?.id ?? null,
    profile_id: tgUser?.user_id ?? null,
    auth_date: validated.auth_date,
  };

  const token = await signSession(claims, jwtSecret, {
    expiresInSeconds: COOKIE_MAX_AGE_SECONDS,
  });

  const isHttps = req.nextUrl.protocol === 'https:';
  const cookie = buildCookie(token, isHttps);

  return jsonResponse(
    {
      ok: true,
      chat_id: validated.user.id,
      telegram_user_id: claims.telegram_user_id,
      profile_id: claims.profile_id,
      is_admin: tgUser?.is_admin ?? false,
    },
    { headers: { 'Set-Cookie': cookie } },
  );
}
