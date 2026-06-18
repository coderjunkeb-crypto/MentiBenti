# Mentoria Hub \u00b7 Telegram Bot

A Telegram-native bridge for the [Mentoria Hub hackathon landing](../index.html).
Not a chat bot in the demo-once-forgotten sense \u2014 a real product artifact:
HMAC-validated Telegram Mini App inside Telegram, deterministic tag-matching
recommendations, 7/3/1-day deadline reminders via Supabase pg_cron, and a
production-grade observability dashboard.

## What's in this folder

```
src/
\u251c\u2500\u2500 app/
\u2502   \u251c\u2500\u2500 api/
\u2502   \u2502   \u251c\u2500\u2500 telegram/webhook/route.ts   \u2190 Telegram \u2192 Next.js entry, secret_token verified
\u2502   \u2502   \u251c\u2500\u2500 telegram/ping/route.ts     \u2190 keep-warm endpoint, /getMe healthcheck
\u2502   \u2502   \u251c\u2500\u2500 cron/send-reminders/route.ts \u2190 called by Supabase pg_cron every 5 min
\u2502   \u2502   \u2514\u2500\u2500 cron/daily-digest/route.ts  \u2190 called by Vercel Cron, 18:00 KZ
\u2502   \u2514\u2500\u2500 admin/bot/page.tsx           \u2190 service-role observability dashboard
\u251c\u2500\u2500 lib/telegram/
\u2502   \u251c\u2500\u2500 bot.ts                \u2190 grammY Bot instance + middleware chain
\u2502   \u251c\u2500\u2500 config.ts             \u2190 zod env validation, fail-fast at boot
\u2502   \u251c\u2500\u2500 throttler.ts          \u2190 transformer-throttler for API rate limit
\u2502   \u251c\u2500\u2500 webhook-runner.ts    \u2190 lazy singleton wrapper around buildBot()
\u2502   \u251c\u2500\u2500 context.ts            \u2190 BotContext flavor (user, webAppUrl, session)
\u2502   \u251c\u2500\u2500 supabase.ts           \u2190 server-side Supabase clients (anon + service_role)
\u2502   \u251c\u2500\u2500 commands/             \u2190 /start, /help, /recommend, /deadlines, /save, /settings, /stats, /broadcast
\u2502   \u251c\u2500\u2500 middleware/           \u2190 error-wrap, log-event, load-user, rate-limit
\u2502   \u251c\u2500\u2500 recommend/             \u2190 scoring.ts (deterministic, no ML), filter.ts
\u2502   \u251c\u2500\u2500 format/               \u2190 messages.ts (HTML escape + cards), keyboards.ts (InlineKeyboard)
\u2502   \u251c\u2500\u2500 mini-app/             \u2190 validate-init-data.ts (HMAC-SHA256 two-key), theme-params.ts
\u2502   \u251c\u2500\u2500 utils/                \u2190 retry.ts (429/5xx/403), hash.ts (chat hash), timezone.ts, dead-letter.ts
supabase/migrations/         \u2190 4 SQL files (schema, RLS, pg_cron, 12 real KZ opportunities seed)
scripts/                     \u2190 set-webhook.ts, seed-supabase.ts, smoke-test.ts
tests/unit/                  \u2190 19 tests (HMAC, JWT, scoring) all green
docs/                        \u2190 design.md, INTEGRATION.md, DEMO.md
```

## Quick start

```bash
# 1. Install
npm install

# 2. Configure
cp .env.example .env.local
# edit .env.local with your TELEGRAM_BOT_TOKEN, etc.

# 3. Apply migrations (via Supabase SQL editor)
# Run supabase/migrations/001..004 in order

# 4. Typecheck and test
npm run typecheck
npm run test

# 5. Dev server
npm run dev

# 6. In another terminal: set webhook (after first deploy)
npm run set-webhook
```

## Tech

- **grammY 1.20.1** \u2014 modern, TS-first, built-in throttler. Chose over
  Telegraf (lags on Bot API versions, sparser docs) and python-telegram-bot
  (separate deploy, slower).
- **Next.js 14 App Router** \u2014 webhook route on Node runtime (grammY doesn't
  run on Edge), admin dashboard on Node (Supabase service_role).
- **Supabase pg_cron** \u2014 for 5-minute reminders. Vercel Cron free tier is
  1/day; pg_cron is 1-min and free.
- **HTML parse_mode** for bot messages \u2014 more reliable than Markdown.
- **No LLM in any user-facing path** \u2014 /recommend is deterministic
  tag-matching. KZ-teen hallucination = trust destroyed.

## Anti-AI-slop discipline

Every line of user-facing copy was reviewed against
[docs/design.md \u00a76 (12-point checklist)](docs/design.md). Highlights:

- No fake names (\"Aidana\", \"Daniyar\") \u2014 only real KZ programs (ENU, KAZNU,
  Bolashak, IChO, etc.)
- No \"Try it / Try now\" in any CTA
- No \"honest / truly / just / really\" anywhere in user-facing text
- No decorative section names (\"What this is not\")
- Brand colors only: `#0A0A0B`, `#161618`, `#EAEAEA`, `#4A4A4E`, `#1A1A1D`, `#FF6B35`
- Accent `#FF6B35` used \u22643 times per visible Telegram message

## See also

- [docs/design.md](docs/design.md) \u2014 the full design contract
- [docs/INTEGRATION.md](docs/INTEGRATION.md) \u2014 how to merge into the friend's project
- [docs/DEMO.md](docs/DEMO.md) \u2014 the 60-second demo path for the video pitch

## License

Hackathon code. No warranty.
