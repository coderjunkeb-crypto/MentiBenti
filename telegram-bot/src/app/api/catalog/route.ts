// src/app/api/catalog/route.ts
//
// Returns the opportunities catalog for the Mini App.
//
// We pull from the friend's `opportunities` table (owned by their Next.js app,
// but we read it here via service_role). The shape is the minimal one the
// Mini App needs; descriptions are trimmed to keep payloads small.
//
// Runtime: nodejs (Supabase JS client + service role key, server-side only).

import type { NextRequest } from 'next/server';
import { verifySession } from '@/lib/telegram/mini-app/jwt';
import { createClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';

const COOKIE_NAME = 'mh_session';

interface OpportunityRow {
  id: string;
  slug: string;
  title: string;
  category: string;
  direction: string;
  format: string;
  deadline: string;
  grade_min: number;
  grade_max: number;
  description: string;
  apply_url: string;
}

export interface CatalogOpportunity {
  id: string;
  slug: string;
  title: string;
  category: string;
  direction: string;
  format: string;
  deadline: string;
  deadline_iso: string;
  days_left: number;
  grade_min: number;
  grade_max: number;
  description: string;
  apply_url: string;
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

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...(init.headers ?? {}),
    },
  });
}

function trimDescription(text: string, max = 220): string {
  if (text.length <= max) return text;
  return text.slice(0, max - 1).trimEnd() + '…';
}

function projectOpportunity(row: OpportunityRow): CatalogOpportunity {
  const deadline = new Date(row.deadline);
  const daysLeft = Number.isFinite(deadline.getTime())
    ? Math.max(0, Math.round((deadline.getTime() - Date.now()) / 86400000))
    : 0;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    category: row.category,
    direction: row.direction,
    format: row.format,
    deadline: row.deadline,
    deadline_iso: deadline.toISOString(),
    days_left: daysLeft,
    grade_min: row.grade_min,
    grade_max: row.grade_max,
    description: trimDescription(row.description),
    apply_url: row.apply_url,
  };
}

export async function GET(req: NextRequest): Promise<Response> {
  const secret = process.env.MINIAPP_JWT_SECRET;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!secret || !supabaseUrl || !serviceKey) {
    return jsonResponse({ ok: false, error: 'server misconfigured' }, { status: 500 });
  }

  // Require an authenticated session — the catalog is only for users coming
  // through the bot. Returns 401 instead of leaking data.
  const token = readCookie(req, COOKIE_NAME);
  if (token) {
    const claims = await verifySession(token, secret);
    if (!claims) {
      return jsonResponse({ ok: false, error: 'session expired or invalid' }, { status: 401 });
    }
  } else {
    return jsonResponse({ ok: false, error: 'no session' }, { status: 401 });
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

  const { data, error } = await supabase
    .from('opportunities')
    .select(
      'id,slug,title,category,direction,format,deadline,grade_min,grade_max,description,apply_url',
    )
    .order('deadline', { ascending: true })
    .limit(100);

  if (error) {
    console.error('[catalog] supabase error', { err: error.message });
    return jsonResponse({ ok: false, error: 'catalog unavailable' }, { status: 503 });
  }

  const rows = (data ?? []) as OpportunityRow[];
  const opportunities = rows.map(projectOpportunity);

  return jsonResponse({
    ok: true,
    count: opportunities.length,
    opportunities,
  });
}
