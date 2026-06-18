# INTEGRATION \u2014 merging the bot into the friend's Next.js project

The friend's project lives at `C:\Users\nured\ZCodeProject\mentoria-hub\`
(Next.js 14.2.35, JS, Supabase, GSAP, Tailwind). They own the landing
integration, the main schema, the dashboard, and the admin. We own the
Telegram bot. This file lists the exact steps to merge.

## Step 1 \u2014 Copy bot library files into the friend's `src/`

```
src/lib/telegram/                    \u2192 their src/lib/telegram/
supabase/migrations/                 \u2192 their supabase/migrations/ (append, don't replace)
supabase/seed/telegram-seed.sql      \u2192 their supabase/seed/ (if separate from migrations)
src/app/api/telegram/webhook/route.ts      \u2192 their src/app/api/telegram/webhook/route.js
src/app/api/telegram/ping/route.ts        \u2192 their src/app/api/telegram/ping/route.js
src/app/api/cron/send-reminders/route.ts  \u2192 their src/app/api/cron/send-reminders/route.js
src/app/api/cron/daily-digest/route.ts   \u2192 their src/app/api/cron/daily-digest/route.js
src/app/api/webapp/                     \u2192 their src/app/api/webapp/ (already exists, ours is TS-converted)
src/app/mini-app/                       \u2192 their src/app/mini-app/ (already exists)
src/app/admin/bot/                      \u2192 their src/app/admin/bot/
src/app/api/catalog/                    \u2192 their src/app/api/catalog/
```

> If their project is `.js` (which it is), convert the `.ts` extensions to `.js`.
> The TS code is plain enough that JS conversion is mechanical \u2014 just remove
> the type annotations. Run `npx tsc --noEmit` (or `npm run typecheck`) on
> the merged result.

## Step 2 \u2014 Update `package.json` dependencies

Add to the friend's `package.json`:

```jsonc
{
  "dependencies": {
    "grammy": "1.20.1",
    "@grammyjs/conversations": "1.2.0",      // optional \u2014 we don't use it
    "@grammyjs/ratelimiter": "1.2.0",
    "@grammyjs/transformer-throttler": "1.2.1",
    "jsonwebtoken": "9.0.2",
    "dotenv": "16.4.5"
  },
  "devDependencies": {
    "@types/jsonwebtoken": "9.0.6",
    "tsx": "4.19.2"
  }
}
```

Then `npm install`.

## Step 3 \u2014 Add env vars to their `.env.local`

Append:

```bash
# Telegram
TELEGRAM_BOT_TOKEN=...
TELEGRAM_WEBHOOK_SECRET=...
TELEGRAM_ADMIN_IDS=...
APP_WEBAPP_URL=https://<their-domain>.vercel.app/mini-app

# Mini App auth
MINIAPP_JWT_SECRET=...

# Cron
CRON_SECRET=...
APP_API_BASE_URL=https://<their-domain>.vercel.app
```

## Step 4 \u2014 Apply bot SQL migrations in Supabase SQL editor

In order:

1. `001_telegram_schema.sql` \u2014 creates telegram_users, bot_reminders,
   bot_events, bot_errors. Safe to re-run (idempotent via `if not exists`).
2. `002_telegram_rls.sql` \u2014 locks all four tables to service_role only.
3. `003_telegram_cron.sql` \u2014 schedules pg_cron jobs. Reads
   `current_setting('app.api_base_url')` and `current_setting('app.cron_secret')`,
   so set these in Supabase: SQL editor \u2192 run
   `ALTER DATABASE postgres SET app.api_base_url = 'https://<your-domain>.vercel.app';`
   and same for `app.cron_secret`.
4. `004_telegram_seed.sql` \u2014 inserts 12 real KZ opportunities
   (relative deadlines so cron always has something to send).

## Step 5 \u2014 Set webhook after deploy

```bash
npm run set-webhook
```

This POSTs to `https://api.telegram.org/bot<token>/setWebhook` with the
secret_token and the deployed URL. After this, every Telegram update hits
`/api/telegram/webhook`.

## Step 6 \u2014 Add keep-warm cron (optional but recommended)

Vercel Functions cold-start 1\u20133s after 5min idle. To avoid this on the
webhook:

1. Sign up at cron-job.org (free).
2. Create a job: GET `https://<your-domain>.vercel.app/api/telegram/ping` every 4 minutes.
3. Done. Function stays warm.

## Step 7 \u2014 Verify in Telegram

1. Open Telegram, find your bot (`@mentoria_hub_bot`).
2. Send `/start` \u2192 onboarding conversation (locale \u2192 grade \u2192 interests \u2192 format).
3. Send `/recommend` \u2192 top-3 opportunities with inline Save/Open buttons.
4. Tap Save on one \u2192 confirms, schedules 3 reminders (7d/3d/1d).
5. Tap \"Open Catalog\" \u2192 Telegram WebView opens the Mini App.
6. After 7d/3d/1d before a saved opportunity's deadline, you'll get a
   bot message with the deadline details.

## What lives in the friend's repo after merge

- `src/lib/telegram/` (~30 files, \u22482000 lines)
- `src/app/api/telegram/`, `src/app/api/cron/`, `src/app/api/webapp/`, `src/app/api/catalog/` (10 routes)
- `src/app/mini-app/` (Mini App page, layout, globals.css)
- `src/app/admin/bot/` (observability dashboard)
- `supabase/migrations/` (4 new files, all idempotent)
- `scripts/` (set-webhook, seed-supabase, smoke-test)
- `tests/unit/` (validate-init-data, jwt)
- `docs/` (design.md, INTEGRATION.md, DEMO.md)
- `package.json` deps (grammY, @grammyjs/*, jsonwebtoken, dotenv, tsx)

## Known integration concerns

- The friend's project uses `.js`, ours is `.ts`. Conversion is mechanical.
- The friend's `opportunities` table may have a different schema; the bot
  reads `slug`, `title`, `description`, `deadline`, `format`, `grade_min`,
  `grade_max`. If their columns differ, update the select in
  `commands/recommend.ts` and the cron routes.
- The friend's `favorites` table may not exist; the `/save` flow uses
  `bot_reminders` directly. If you want full integration with their favorites,
  add an INSERT into their table on save.
- The bot assumes `bot_user_id` references `profiles.id`; if their schema
  has a different name, update the FK in `001_telegram_schema.sql`.
