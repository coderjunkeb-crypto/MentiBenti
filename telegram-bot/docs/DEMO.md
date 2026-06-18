# DEMO \u2014 the 60-second pitch path

Use this script when recording the 40-second Telegram segment of the pitch
video. Two minutes total including camera cuts; ~60s of pure screen demo.

## Pre-demo (off-camera, ~2 min)

1. Make sure the bot is deployed and the webhook is set.
2. Open Telegram on your phone with the bot already onboarded
   (`/start` done, profile complete).
3. Have one saved opportunity with a deadline in ~3 days
   (so we can show the 3-day reminder in the demo).
4. Open `https://mentoria-hub.vercel.app/mini-app` in Telegram
   (send `/start` \u2192 tap \"Open Catalog\" button).
5. Open `https://mentoria-hub.vercel.app/admin/bot` in a desktop browser
   tab (operator view).

## The 60-second demo (record this)

| Time | Action | What viewer sees |
|---|---|---|
| 0:00 | Camera cut to Telegram | Phone screen showing bot conversation |
| 0:02 | Type `/recommend` | Bot replies with top-3 opportunities, each with inline `Save \u2605` button |
| 0:08 | Tap `Save \u2605` on one card | Bot confirms: \"Saved. We'll remind you 7/3/1 days before.\" |
| 0:12 | Tap \"Open Catalog\" | Mini App opens inside Telegram (no browser, no context switch) |
| 0:18 | Scroll the catalog | Items render with the same brand colors as the landing (`#0A0A0B`, `#FF6B35`) |
| 0:24 | Camera cut to desktop browser | Open `https://mentoria-hub.vercel.app/admin/bot` |
| 0:28 | Show the dashboard | 3 KPI tiles (active users, reminders sent, open errors) + recent events table |
| 0:36 | Voice over | \"Mentoria's audience lives in Telegram. We didn't build a chat bot \u2014 we built a Telegram-native product. The catalog opens without leaving Telegram. Recommendations match your grade and interests. Reminders fire at the right time, not 3am. The bridge is real.\" |
| 0:52 | Camera cut to landing | Final brand shot |
| 0:60 | End | |

## What's NOT in the demo (saves time, avoids slop)

- Live typing animations \u2014 nothing animates that's not real
- Faked UI \u2014 the Mini App actually fetches from `/api/catalog`
- Fake data \u2014 every opportunity shown is a real KZ program (ENU,
  KAZNU, Bolashak, IChO, etc.)
- Fake progress bars \u2014 the admin dashboard queries real counts from
  `bot_events` and `bot_reminders`

## What to say (one paragraph)

\"Mentoria's audience lives in Telegram. We didn't build a chat bot that
sends notifications \u2014 we built a Telegram-native product. The catalog
opens inside Telegram as a Mini App, with no browser context switch.
Recommendations are computed from the user's grade and interests using a
deterministic tag-matching algorithm \u2014 no LLM hallucination, no fake
UI. Seven-, three-, and one-day deadline reminders are scheduled at
save time and fired by Supabase pg_cron every five minutes. The bridge
is real, observable, and grounded in the channel where Mentoria's 1000+
students already live.\"

## Demo data we actually have (verified)

- 12 real KZ opportunities seeded (EN, KAZNU, Bolashak, IChO, etc.)
- 5 courses × 4 lessons each (seeded by the friend's project)
- Test users with grade, interests, format set (you create them via /start)
- Saved opportunities (you create them via Save button)

## Common judge questions and answers

**Q: How do you handle spam or abuse?**
A: Per-user rate limit (10 cmd/min new, 30/min verified). Beyond that,
   global `transformer-throttler` keeps us under Telegram's 30 msg/s cap.
   Users who block the bot are auto-marked inactive on first 403.

**Q: What happens if Supabase is down during a reminder window?**
A: The cron picks up reminders every 5 minutes. If a reminder is missed,
   we retry with backoff. If Supabase is down for >1 hour, reminders
   stack up and fire when service returns \u2014 still useful, just delayed.

**Q: How do you avoid hallucinating programs to students?**
A: All recommendations are pulled from a curated Supabase table of real,
   verified KZ programs. The recommendation engine is a deterministic
   tag-matching algorithm \u2014 no LLM in the request path.

**Q: Is the Mini App secure?**
A: initData is validated server-side using HMAC-SHA256 with a two-key
   derivation (bot_token + \"WebAppData\" constant). Tampered data is
   rejected with 401. The auth_date is checked against a 5-minute window
   to prevent replay. See `tests/unit/validate-init-data.test.ts` for
   the test matrix.

**Q: How does the bot scale?**
A: Next.js Function (Node runtime) handles one update at a time. For
   higher load, switch to grammY runner with `runWebhook` on multiple
   processes. Reminders use Supabase pg_cron + a queue table that we
   batch-process with a 50ms stagger (20 msg/s, well under Telegram's
   30/s global cap).
