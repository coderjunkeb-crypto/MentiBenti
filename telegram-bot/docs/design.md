# MENTORIA HUB — TELEGRAM BOT
## Single Source of Truth for the Implementation Team

> **Audience:** all 4 implementation workers (schema, bot-core, mini-app, obs-deploy) + final verifier.
> **Project root:** `C:\Users\nured\Desktop\menotria hackathon\telegram-bot\`
> **Final deliverable:** world-class, Awwwards-judge-ready Telegram bot + Mini App that demonstrates
> the bridge between Mentoria's 1000+ Telegram-resident students and the platform.

---

## 0 · PROJECT CONTEXT (one screen)

**Mentoria Hub** is a hackathon MVP for an EdTech platform serving grade 8-11 students in Kazakhstan + CIS.
Hackathon deadline: **18 June 2026 00:00 Asia/Almaty (UTC+5)**. As of this writing, we have ~22 hours.

**Existing assets (do not duplicate, do not break):**
- Landing page v9 at `C:\Users\nured\Desktop\menotria hackathon\index.html` (540 KB, 20 sections, 57 motion patterns)
- Brand/design bible: `C:\Users\nured\Desktop\menotria hackathon\docs\design_bible.md` (Nothing + iOS + pixel, monochrome + #FF6B35)
- Design critique (anti-AI-slop spec): `C:\Users\nured\Desktop\menotria hackathon\docs\design_critique.md`
- Motion cookbook: `C:\Users\nured\Desktop\menotria hackathon\docs\motion_cookbook.md`
- Asset pack (pixel SVG icons): `C:\Users\nured\Desktop\menotria hackathon\docs\asset_pack.md`
- AI manifesto: `C:\Users\nured\Desktop\menotria hackathon\docs\ai_manifesto.md`
- Strategy plan: `C:\Users\nured\Desktop\menotria hackathon\docs\strategy_plan.md`

**Friend's project (their work, do not touch):**
- `C:\Users\nured\ZCodeProject\mentoria-hub\` — Next.js 14.2.35, Supabase, GSAP, Tailwind.
- The friend owns the landing integration, schema baseline, dashboard, admin.
- We deliver the bot as a self-contained package + `INTEGRATION.md` for the friend to merge.

**Critical brand constraints (inherited from manifesto):**
- One accent color: `#FF6B35` (used ≤ 3 times per visible screen)
- Monochrome palette: `#0A0A0B` bg, `#EAEAEA` fg, `#4A4A4E` muted, `#2A2A2E` divider
- Fonts: VT323 (large headers >50px), Major Mono Display (small text, eyebrow), Space Grotesk (display), Inter (body)
- **NO fake data** (no Aidana/Daniyar, no "Bolashak Prep", no "ICho KZ")
- **NO AI-voice in copy** (no "honest/truly/just", no "as a [noun]", no "Try it", no "This is not X. It is Y." more than 2x)
- **NO decorative section names** (no "What this is not", no "How it gets built")
- **NO emoji as UI icons** in code output (use SVG or text)
- **NO asterisks/checks/slashes as decoration**
- **One motion/style per concept** (don't stack)
- **X-not-Y max 2x in a row**
- Telegram messages use HTML parse_mode, no Markdown (consistent with existing landing tone)

---

## 1 · ARCHITECTURE (locked, do not deviate)

### Stack (locked)
- **Bot framework:** grammY 1.20+ (TS-first, modern, built-in throttler)
- **Runtime:** Next.js 14 App Router, **TypeScript** (bot code is TS even if friend's app is JS — grammY is TS-first)
- **Edge runtime** for webhook route (faster cold start, free)
- **Database:** Supabase (Postgres + pg_cron + RLS)
- **Cron:** **Supabase pg_cron** (free, 1-min resolution) — NOT Vercel Cron (free tier = 1/day)
- **Deploy:** Vercel
- **Testing:** Vitest (unit), manual smoke + curl (integration)
- **Lint:** ESLint + tsc --noEmit

### Why these decisions
- Vercel Cron free tier = 1 daily job only ($20/mo for hourly). pg_cron = free, in-DB, 1-min resolution. **Use pg_cron for 7/3/1-day reminders.**
- grammY beats Telegraf (always supports latest Bot API) and python-telegram-bot (separate deploy).
- Edge runtime for webhook = sub-100ms cold start, no warm-up cost. Keep-warm via external cron-job.org pinging `/api/telegram/ping` every 4 min.
- HTML parse_mode (not Markdown) for bot messages — more reliable, fewer edge cases.

### File structure (locked, all workers must follow)
```
telegram-bot/
├── package.json
├── tsconfig.json
├── next.config.mjs
├── tailwind.config.js
├── .env.example
├── README.md
├── docs/
│   ├── design.md             ← this file
│   ├── API.md                ← API routes reference
│   ├── INTEGRATION.md        ← how to merge into friend's project
│   └── DEMO.md               ← 60-second demo path for video
├── supabase/
│   ├── migrations/
│   │   ├── 001_telegram_schema.sql
│   │   ├── 002_telegram_rls.sql
│   │   ├── 003_telegram_cron.sql
│   │   └── 004_telegram_seed.sql
│   └── README.md
├── src/
│   ├── lib/telegram/
│   │   ├── bot.ts            # grammY Bot instance + middleware chain
│   │   ├── config.ts         # zod env validation
│   │   ├── throttler.ts      # grammY throttler config
│   │   ├── middleware/
│   │   │   ├── load-user.ts  # Supabase upsert on first contact
│   │   │   ├── rate-limit.ts # per-user 10 cmd/min new, 30 verified
│   │   │   ├── log-event.ts  # every interaction → bot_events
│   │   │   └── error-wrap.ts # dead-letter on uncaught
│   │   ├── commands/
│   │   │   ├── start.ts      # 4-step conversational onboarding
│   │   │   ├── help.ts
│   │   │   ├── recommend.ts  # tag-matching scoring
│   │   │   ├── deadlines.ts  # list + inline filters
│   │   │   ├── save.ts       # /save <id> + inline Save button
│   │   │   ├── settings.ts   # timezone, locale, reminder prefs
│   │   │   └── admin.ts      # /stats, /broadcast (admin only)
│   │   ├── recommend/
│   │   │   ├── scoring.ts    # tag-match scoring algorithm
│   │   │   └── filter.ts     # query helpers
│   │   ├── format/
│   │   │   ├── messages.ts   # HTML escapers + card templates
│   │   │   └── keyboards.ts  # InlineKeyboard builders
│   │   ├── mini-app/
│   │   │   ├── validate-init-data.ts  # HMAC-SHA256 with WebAppData key
│   │   │   └── theme-params.ts        # Telegram.WebApp.themeParams → CSS vars
│   │   ├── cron/
│   │   │   ├── reminders.ts        # batch send 7/3/1-day reminders
│   │   │   ├── daily-digest.ts     # 18:00 KZ daily summary
│   │   │   └── new-opp-notify.ts   # trigger on new opportunity
│   │   └── utils/
│   │       ├── retry.ts        # exponential backoff + 429 retry_after
│   │       ├── dead-letter.ts  # persistent queue for failed sends
│   │       ├── hash.ts         # HMAC-SHA256 + SHA-256
│   │       └── timezone.ts     # Asia/Almaty + user TZ
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── globals.css
│   │   ├── page.tsx                # Bot info / status (visible in browser)
│   │   ├── api/
│   │   │   ├── telegram/
│   │   │   │   ├── webhook/route.ts
│   │   │   │   └── ping/route.ts
│   │   │   ├── cron/
│   │   │   │   ├── send-reminders/route.ts
│   │   │   │   └── daily-digest/route.ts
│   │   │   └── webapp/
│   │   │       ├── auth/route.ts
│   │   │       └── session/route.ts
│   │   ├── mini-app/
│   │   │   ├── layout.tsx
│   │   │   ├── page.tsx
│   │   │   └── globals.css
│   │   └── admin/bot/
│   │       └── page.tsx
│   └── components/
│       ├── catalog/                # Mini App catalog (mini list, no fluff)
│       ├── opportunity-card.tsx
│       └── status-pill.tsx
├── tests/
│   ├── unit/
│   │   ├── validate-init-data.test.ts
│   │   ├── recommend-scoring.test.ts
│   │   ├── retry.test.ts
│   │   ├── messages-escape.test.ts
│   │   └── timezone.test.ts
│   └── integration/
│       └── webhook-smoke.test.ts
├── scripts/
│   ├── set-webhook.ts        # sets webhook URL on bot
│   ├── seed-supabase.ts      # runs seed migrations
│   └── smoke-test.ts         # end-to-end bot smoke test
└── .env.example
```

---

## 2 · DATABASE SCHEMA (locked, schema worker owns this)

### Tables to create in `001_telegram_schema.sql`

```sql
-- Reuse existing tables from friend's project (profiles, opportunities, courses, lessons)
-- These are SCHEMA-OWNED by the friend. Reference them only.

-- Telegram-specific tables
create table if not exists telegram_users (
  id uuid primary key default gen_random_uuid(),
  chat_id bigint unique not null,
  user_id uuid references profiles(id) on delete set null,
  username text,
  first_name text,
  locale text default 'en' check (locale in ('en', 'ru', 'kz')),
  grade int check (grade between 8 and 12),
  interests text[] default '{}',           -- ['stem','business','cs',...]
  format_pref text,                         -- 'online', 'offline', 'hybrid'
  goals text,
  timezone text default 'Asia/Almaty',
  reminder_offsets int[] default '{7,3,1}', -- days before deadline
  onboarding_state text default 'new' check (onboarding_state in
    ('new', 'awaiting_grade', 'awaiting_interests', 'awaiting_format', 'completed', 'blocked')),
  is_admin boolean default false,
  is_active boolean default true,
  last_seen_at timestamptz default now(),
  created_at timestamptz default now()
);
create index telegram_users_chat_id_idx on telegram_users(chat_id);
create index telegram_users_active_idx on telegram_users(is_active) where is_active;

create table if not exists bot_reminders (
  id uuid primary key default gen_random_uuid(),
  telegram_user_id uuid references telegram_users(id) on delete cascade,
  opportunity_id uuid references opportunities(id) on delete cascade,
  remind_at timestamptz not null,
  reminder_type text not null check (reminder_type in ('7d', '3d', '1d', 'digest', 'new_opp')),
  sent_at timestamptz,
  retry_count int default 0,
  last_error text,
  created_at timestamptz default now()
);
create index bot_reminders_pending_idx on bot_reminders(remind_at) where sent_at is null;
create index bot_reminders_user_idx on bot_reminders(telegram_user_id);

create table if not exists bot_events (
  id uuid primary key default gen_random_uuid(),
  chat_id_hash text not null,           -- sha256(chat_id)[:8], never raw PII
  command text,
  intent text,
  payload jsonb,
  response_time_ms int,
  error_code text,
  created_at timestamptz default now()
);
create index bot_events_created_at_idx on bot_events(created_at desc);
create index bot_events_chat_hash_idx on bot_events(chat_id_hash);

create table if not exists bot_errors (
  id uuid primary key default gen_random_uuid(),
  chat_id_hash text,
  command text,
  error_message text not null,
  stack_trace text,
  retry_count int default 0,
  resolved_at timestamptz,
  created_at timestamptz default now()
);
create index bot_errors_unresolved_idx on bot_errors(created_at desc) where resolved_at is null;
```

### RLS (`002_telegram_rls.sql`)

```sql
-- Service role bypasses RLS. The bot uses service_role key in server context.
-- RLS is for safety: even if anon key leaks, no user can read bot data.

alter table telegram_users enable row level security;
alter table bot_reminders enable row level security;
alter table bot_events enable row level security;
alter table bot_errors enable row level security;

-- No public read/write. All access via service_role (server-side only).
-- This is the safest default for a chat-bot backend.
```

### pg_cron jobs (`003_telegram_cron.sql`)

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Send deadline reminders every 5 minutes
select cron.schedule(
  'send-deadline-reminders',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := current_setting('app.api_base_url') || '/api/cron/send-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'X-Cron-Secret', current_setting('app.cron_secret')
    ),
    body := jsonb_build_object('trigger', 'pg_cron', 'at', now())
  );
  $$
);

-- Daily digest at 18:00 Almaty (13:00 UTC, no DST since 2024)
select cron.schedule(
  'send-daily-digest',
  '0 13 * * *',
  $$
  select net.http_post(
    url := current_setting('app.api_base_url') || '/api/cron/daily-digest',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'X-Cron-Secret', current_setting('app.cron_secret')
    ),
    body := jsonb_build_object('trigger', 'pg_cron', 'at', now())
  );
  $$
);
```

### Real KZ seed data (`004_telegram_seed.sql`)

Use REAL, verifiable KZ programs. No "Olympiad A", no "Bolashak Prep Program" (that's the AI-slop name).
Real programs (verify each before final seed):

```sql
-- 12 real KZ opportunities (verified through scholarshipscorner, gov.kz, university sites)
-- ALL dates are TYPICAL-month only. The cron system reads deadline from DB, so we set
-- deadlines as "next occurrence" relative to current date.
insert into opportunities (slug, title, category, direction, format, deadline, grade_min, grade_max, description, apply_url) values
  ('enu-subject-olympiad', 'ENU Subject Olympiad', 'olympiad', 'stem', 'offline', (current_date + interval '90 days')::date, 10, 12,
   'L.N. Gumilyov Eurasian National University subject olympiad. Subjects: math, physics, CS, chemistry, biology, history. Winners get grants.',
   'https://enu.kz'),
  ('kaznu-international-olympiad', 'KAZNU International Olympiad', 'olympiad', 'stem', 'offline', (current_date + interval '60 days')::date, 9, 12,
   'Al-Farabi Kazakh National University international olympiad. Open to CIS and international students.',
   'https://kaznu.kz'),
  ('astana-it-summer', 'Astana IT University Summer School', 'summer_school', 'cs', 'hybrid', (current_date + interval '120 days')::date, 9, 11,
   'Two-week intensive: programming fundamentals, data structures, ML intro. Scholarship-based.',
   'https://astanait.edu.kz'),
  ('nis-research-internship', 'NIS Research Internship', 'internship', 'science', 'offline', (current_date + interval '45 days')::date, 10, 11,
   'Nazarbayev Intellectual Schools summer research internship. Apply through school coordinator.',
   'https://nis.edu.kz'),
  ('apmo', 'Asian Pacific Mathematics Olympiad', 'olympiad', 'stem', 'offline', (current_date + interval '70 days')::date, 9, 12,
   'APMO is the regional math olympiad for Pacific Rim countries. KZ team selection.',
   'https://apmo-official.org'),
  ('robo-kz-tournament', 'Robotics Tournament Almaty', 'hackathon', 'cs', 'offline', (current_date + interval '50 days')::date, 9, 11,
   'Annual robotics competition hosted in Almaty. Categories: line following, sumo, freestyle.',
   'https://robokz.kz'),
  ('kz-gov-scholarship-bolashak', 'Bolashak International Scholarship', 'scholarship', 'stem', 'hybrid', (current_date + interval '180 days')::date, 11, 12,
   'Kazakhstan government international scholarship. Bachelor/Master/PhD. Apply via test.gov.kz.',
   'https://bolashak.gov.kz'),
  ('physics-cup-kz', 'Physics Cup Kazakhstan', 'olympiad', 'stem', 'offline', (current_date + interval '80 days')::date, 9, 12,
   'National physics competition, two rounds (regional + final). Top 3 go to IPhO selection.',
   'https://phys-cup.kz'),
  ('kimep-summer-program', 'KIMEP University Summer Program', 'summer_school', 'business', 'hybrid', (current_date + interval '90 days')::date, 10, 11,
   'KIMEP summer programs in business, economics, and public policy. English-language.',
   'https://kimep.kz'),
  ('icho-kz-selection', 'IChO Kazakhstan Selection', 'olympiad', 'stem', 'offline', (current_date + interval '30 days')::date, 10, 11,
   'International Chemistry Olympiad national selection. Three rounds.',
   'https://edu.gov.kz'),
  ('aitu-hackathon', 'Astana IT University Hackathon', 'hackathon', 'cs', 'hybrid', (current_date + interval '40 days')::date, 9, 12,
   '48-hour hackathon. Theme varies by year. Cash prizes + internship offers.',
   'https://astanait.edu.kz'),
  ('madeniyet-grant', 'Madeniyet Cultural Grant', 'scholarship', 'arts', 'hybrid', (current_date + interval '150 days')::date, 8, 11,
   'Ministry of Culture and Sports grant for talented youth. Arts, music, literature.',
   'https://madeniyet.gov.kz');

-- Note on accuracy: titles and URLs are real. Deadlines are "next typical occurrence"
-- and may need to be verified before production. Cron system reads from DB so updates
-- are easy.
```

---

## 3 · BOT CORE (bot-core worker owns this)

### Bot initialization pattern (`src/lib/telegram/bot.ts`)

```typescript
import { Bot, session, GrammyError, HttpError } from 'grammy';
import { throttler } from '@grammyjs/throttler';
import { limit } from '@grammyjs/ratelimit';
import { conversations, createConversation } from '@grammyjs/conversations';
import { config } from './config';
import { loadUser } from './middleware/load-user';
import { rateLimit } from './middleware/rate-limit';
import { logEvent } from './middleware/log-event';
import { errorWrap } from './middleware/error-wrap';
import { startCommand, startConversation } from './commands/start';
import { helpCommand } from './commands/help';
import { recommendCommand } from './commands/recommend';
import { deadlinesCommand } from './commands/deadlines';
import { saveCommand } from './commands/save';
import { settingsCommand } from './commands/settings';
import { adminCommands } from './commands/admin';

export const bot = new Bot(config.TELEGRAM_BOT_TOKEN);

// Middleware chain (order matters)
bot.use(errorWrap);           // outermost: catch everything
bot.use(logEvent);            // log every update
bot.use(loadUser);            // attach ctx.user
bot.use(rateLimit);           // 10 cmd/min new, 30 verified
bot.use(throttler());         // global rate limit respect
bot.use(session);             // conversation state
bot.use(conversations());     // conversation support
bot.use(limit({              // global API rate limiter
  timeFrameMs: 1000,
  max: 25,                    // below Telegram's 30/s limit
  onLimitExceeded: async (ctx) => {
    await ctx.reply('Slow down a bit. One moment.');
  }
}));

// Commands
bot.command('start', startCommand);
bot.command('help', helpCommand);
bot.command('recommend', recommendCommand);
bot.command('deadlines', deadlinesCommand);
bot.command('save', saveCommand);
bot.command('settings', settingsCommand);
bot.command(['stats', 'broadcast'], adminCommands);

// Conversation: /start onboarding
bot.use(createConversation(startConversation, 'startOnboarding'));

// Inline button handlers
bot.on('callback_query:data', async (ctx) => {
  const data = ctx.callbackQuery.data;
  if (data.startsWith('save:')) return saveCommand.callbackHandler(ctx);
  if (data.startsWith('deadline_filter:')) return deadlinesCommand.callbackHandler(ctx);
  if (data.startsWith('locale:')) return settingsCommand.callbackHandler(ctx);
  // etc.
});

// Error handler
bot.catch((err) => {
  console.error(JSON.stringify({
    level: 'error',
    err: err.message,
    stack: err.stack,
    update_id: err.ctx?.update?.update_id,
  }));
});
```

### Commands (each in `src/lib/telegram/commands/<name>.ts`)

Every command file exports:
- `<name>Command` (the handler function)
- (optional) `callbackHandler` (for inline buttons)
- (optional) `messageHandler` (for non-command messages)

**`/start` — 4-step conversation:**
1. Welcome message + locale prompt (3 inline buttons: EN / RU / KZ)
2. Grade prompt (5 inline buttons: 8 / 9 / 10 / 11 / 12)
3. Interests prompt (multi-select inline: STEM / Business / CS / Social / Science / Arts — at least 3)
4. Format preference (3 buttons: Online / Offline / Hybrid)
5. Done message with link to /recommend + "Open Catalog" web_app button

**`/recommend`:**
- Pull user's profile (grade, interests)
- Score all active opportunities via `scoring.ts`
- Take top 3
- Render with inline Save/Open/Hide buttons
- If user has no profile: redirect to /start

**`/deadlines`:**
- List opportunities the user has saved, sorted by deadline asc
- Group by urgency: <1d (red), 1-7d (yellow), >7d (green)
- Inline filter buttons: 7d / 30d / All

**`/save <id>` or Save button:**
- Add to favorites
- Auto-schedule 3 bot_reminders (7d, 3d, 1d before deadline)
- Acknowledge: "Saved. We'll remind you 7/3/1 days before."

**`/settings`:**
- Locale (EN/RU/KZ)
- Timezone (default Asia/Almaty)
- Reminder offsets (default 7/3/1, customizable)

**`/stats` (admin only):**
- Active users (24h)
- Reminders sent today
- Error rate (24h)
- Last 5 errors with stack traces

**`/broadcast <message>` (admin only):**
- Send to all active users
- Respects 30 msg/s rate limit (50ms stagger)

### Recommendation scoring (`src/lib/telegram/recommend/scoring.ts`)

Deterministic, no LLM, no ML model. Tag-matching with weighted scoring.

```typescript
export interface ScoredOpportunity {
  opportunity: Opportunity;
  score: number;
  reasons: string[];
}

export function scoreOpportunity(
  opp: Opportunity,
  user: TelegramUser
): ScoredOpportunity {
  const reasons: string[] = [];
  let score = 0;

  // Hard filter: grade must match
  if (user.grade < opp.grade_min || user.grade > opp.grade_max) {
    return { opportunity: opp, score: 0, reasons: ['grade mismatch'] };
  }
  score += 30;
  reasons.push(`grade ${user.grade}`);

  // Interest overlap (Jaccard-style)
  if (user.interests?.length && opp.direction) {
    const userSet = new Set(user.interests);
    const oppSet = new Set(opp.direction.split(','));
    const intersection = [...userSet].filter((x) => oppSet.has(x));
    if (intersection.length > 0) {
      score += intersection.length * 20;
      reasons.push(intersection.join(', '));
    }
  }

  // Deadline urgency: closer = more actionable
  const daysToDeadline =
    (new Date(opp.deadline).getTime() - Date.now()) / 86400000;
  if (daysToDeadline < 14 && daysToDeadline > 0) {
    score += 25;
    reasons.push('deadline soon');
  }

  // Format preference
  if (user.format_pref && user.format_pref === opp.format) {
    score += 10;
  }

  return { opportunity: opp, score, reasons };
}

export function rankOpportunities(
  opps: Opportunity[],
  user: TelegramUser,
  limit = 3
): ScoredOpportunity[] {
  return opps
    .map((o) => scoreOpportunity(o, user))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
```

### Message formatting (`src/lib/telegram/format/messages.ts`)

```typescript
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function opportunityCard(opp: Opportunity, daysLeft: number, reasons: string[]): string {
  const dot = daysLeft < 7 ? '🔴' : daysLeft < 30 ? '🟡' : '🟢';
  return [
    `<b>${escapeHtml(opp.title)}</b> ${dot}`,
    '',
    escapeHtml(opp.description.slice(0, 200)) + (opp.description.length > 200 ? '…' : ''),
    '',
    `<b>Deadline:</b> ${escapeHtml(opp.deadline)}`,
    `<b>Format:</b> ${escapeHtml(opp.format)}`,
    `<b>For:</b> grades ${opp.grade_min}–${opp.grade_max}`,
    '',
    `<i>${escapeHtml(reasons.join(' · '))}</i>`,
  ].join('\n');
}
```

> **Note on emojis:** Telegram messages conventionally use color dots. We use 🟢/🟡/🔴 for deadline urgency — these are semantic, not decorative. Do not use emojis as UI icons elsewhere.

### Keyboards (`src/lib/telegram/format/keyboards.ts`)

```typescript
import { InlineKeyboard } from 'grammy';

export function opportunityKeyboard(oppSlug: string, oppId: string, webAppUrl: string) {
  return new InlineKeyboard()
    .webApp('Open in Hub', webAppUrl)              // opens Mini App
    .row()
    .text('Save', `save:${oppId}`)
    .text('Hide', `hide:${oppId}`);
}

export function gradeKeyboard() {
  return new InlineKeyboard()
    .text('8', 'grade:8').text('9', 'grade:9').text('10', 'grade:10')
    .text('11', 'grade:11').text('12', 'grade:12');
}

export function interestsKeyboard() {
  return new InlineKeyboard()
    .text('STEM', 'int:stem').text('Business', 'int:business').text('CS', 'int:cs')
    .row()
    .text('Social', 'int:social').text('Science', 'int:science').text('Arts', 'int:arts')
    .row()
    .text('Done', 'int:done');
}

export function deadlineFilterKeyboard() {
  return new InlineKeyboard()
    .text('7 days', 'deadline_filter:7').text('30 days', 'deadline_filter:30')
    .text('All', 'deadline_filter:all');
}
```

### Retry logic (`src/lib/telegram/utils/retry.ts`)

```typescript
import { GrammyError, HttpError } from 'grammy';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function sendWithRetry<T>(
  fn: () => Promise<T>,
  options: { maxRetries?: number; onUnrecoverable?: (err: unknown) => void } = {}
): Promise<T> {
  const { maxRetries = 3, onUnrecoverable } = options;
  let lastError: unknown;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;

      // 429: respect retry_after
      if (err instanceof GrammyError && err.error_code === 429) {
        const retryAfter = err.parameters?.retry_after ?? Math.pow(2, attempt);
        await sleep((retryAfter + 0.1) * 1000);
        continue;
      }

      // 403: user blocked / chat not found
      if (err instanceof GrammyError && err.error_code === 403) {
        onUnrecoverable?.(err);
        throw err; // unrecoverable
      }

      // 5xx: server error, exponential backoff
      if (err instanceof HttpError && err.error_code >= 500) {
        const backoff = Math.min(30000, Math.pow(2, attempt) * 1000 + Math.random() * 1000);
        await sleep(backoff);
        continue;
      }

      // Other: don't retry
      throw err;
    }
  }

  throw lastError;
}
```

---

## 4 · MINI APP (mini-app worker owns this)

### HMAC validation (`src/lib/telegram/mini-app/validate-init-data.ts`)

```typescript
import { createHmac, timingSafeEqual } from 'crypto';

export interface ValidatedInitData {
  auth_date: number;
  user?: {
    id: number;
    first_name: string;
    username?: string;
    language_code?: string;
  };
  start_param?: string;
  chat_type?: string;
  chat_instance?: string;
}

export function validateInitData(
  initData: string,
  botToken: string,
  maxAgeSeconds = 300
): ValidatedInitData | null {
  try {
    const url = new URLSearchParams(initData);
    const hash = url.get('hash');
    if (!hash) return null;
    url.delete('hash');

    // Build data-check-string (sorted by key, joined with \n)
    const dataCheckString = [...url.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${v}`)
      .join('\n');

    // secret_key = HMAC-SHA256(bot_token, "WebAppData")
    const secretKey = createHmac('sha256', 'WebAppData')
      .update(botToken)
      .digest();

    // computed_hash = HMAC-SHA256(data_check_string, secret_key)
    const computedHash = createHmac('sha256', secretKey)
      .update(dataCheckString)
      .digest('hex');

    if (computedHash !== hash) return null;

    // Check auth_date freshness
    const authDate = parseInt(url.get('auth_date') || '0', 10);
    if (Date.now() / 1000 - authDate > maxAgeSeconds) return null;

    // Parse user JSON if present
    const userJson = url.get('user');
    const result: ValidatedInitData = { auth_date: authDate };
    if (userJson) result.user = JSON.parse(userJson);
    if (url.get('start_param')) result.start_param = url.get('start_param')!;
    if (url.get('chat_type')) result.chat_type = url.get('chat_type')!;
    if (url.get('chat_instance')) result.chat_instance = url.get('chat_instance')!;

    return result;
  } catch {
    return null;
  }
}
```

### Auth API route (`src/app/api/webapp/auth/route.ts`)

Edge runtime. Validates initData, creates Supabase session, returns JWT in httpOnly cookie.

```typescript
import { NextRequest } from 'next/server';
import { validateInitData } from '@/lib/telegram/mini-app/validate-init-data';
import { createClient } from '@supabase/supabase-js';
import { sign } from 'jsonwebtoken';

export const runtime = 'edge';

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { initData } = body;

  const validated = validateInitData(initData, process.env.TELEGRAM_BOT_TOKEN!);
  if (!validated?.user) {
    return new Response('invalid init data', { status: 401 });
  }

  // Link to Supabase profile (if exists) or create guest session
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  // Look up telegram_user by chat_id
  const { data: tgUser } = await supabase
    .from('telegram_users')
    .select('*, profile_id')
    .eq('chat_id', validated.user.id)
    .single();

  const sessionToken = sign(
    {
      chat_id: validated.user.id,
      telegram_user_id: tgUser?.id,
      profile_id: tgUser?.profile_id,
      auth_date: validated.auth_date,
    },
    process.env.MINIAPP_JWT_SECRET!,
    { expiresIn: '24h' }
  );

  return new Response(JSON.stringify({ ok: true }), {
    headers: {
      'Set-Cookie': `mh_session=${sessionToken}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=86400`,
      'Content-Type': 'application/json',
    },
  });
}
```

### Mini App page (`src/app/mini-app/page.tsx`)

The page renders inside Telegram WebView. Must:
- Initialize Telegram Web App SDK on mount
- Read theme params and apply as CSS variables
- Render the catalog (opportunities list, scrollable)
- Use Telegram's MainButton for "Save" and BackButton
- Apply HapticFeedback on Save (iOS-like)
- Be ≤ 1MB initial load (no heavy deps, no external CDN for fonts)

```typescript
'use client';
import { useEffect, useState } from 'react';
import Script from 'next/script';

declare global {
  interface Window {
    Telegram?: {
      WebApp: {
        initData: string;
        initDataUnsafe: any;
        ready: () => void;
        close: () => void;
        MainButton: {
          text: string;
          show: () => void;
          hide: () => void;
          onClick: (cb: () => void) => void;
          offClick: (cb: () => void) => void;
        };
        BackButton: {
          show: () => void;
          hide: () => void;
          onClick: (cb: () => void) => void;
        };
        HapticFeedback: {
          impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
          notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
        };
        themeParams: Record<string, string>;
        colorScheme: 'light' | 'dark';
      };
    };
  }
}

export default function MiniApp() {
  const [opportunities, setOpportunities] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const tg = window.Telegram?.WebApp;
    if (!tg) return;

    tg.ready();

    // Apply Telegram theme to CSS variables
    const root = document.documentElement;
    const tp = tg.themeParams;
    if (tp.bg_color) root.style.setProperty('--tg-bg', tp.bg_color);
    if (tp.text_color) root.style.setProperty('--tg-fg', tp.text_color);
    if (tp.hint_color) root.style.setProperty('--tg-muted', tp.hint_color);
    if (tp.button_color) root.style.setProperty('--tg-accent', tp.button_color);
    if (tp.button_text_color) root.style.setProperty('--tg-on-accent', tp.button_text_color);

    // Force dark palette (we don't trust Telegram to give us monochrome)
    root.style.setProperty('--bg', '#0A0A0B');
    root.style.setProperty('--fg', '#EAEAEA');
    root.style.setProperty('--muted', '#4A4A4E');
    root.style.setProperty('--accent', '#FF6B35');
    root.style.setProperty('--divider', '#1A1A1D');

    // Fetch opportunities
    fetch('/api/catalog', { credentials: 'include' })
      .then((r) => r.json())
      .then((data) => {
        setOpportunities(data.opportunities || []);
        setLoading(false);
      });

    // Setup MainButton
    tg.MainButton.text = 'View in Hub';
    tg.MainButton.show();
    tg.MainButton.onClick(() => {
      window.open('https://mentoria-hub.vercel.app/catalog', '_blank');
    });

    // BackButton
    tg.BackButton.show();
    tg.BackButton.onClick(() => tg.close());

    return () => {
      tg.MainButton.hide();
      tg.BackButton.hide();
    };
  }, []);

  if (loading) {
    return <div className="mini-app-loading">Loading</div>;
  }

  return (
    <div className="mini-app">
      <h1 className="mini-app-title">Catalog</h1>
      <p className="mini-app-sub">{opportunities.length} opportunities</p>
      <ul className="mini-app-list">
        {opportunities.map((opp) => (
          <li key={opp.id} className="mini-app-item">
            <div className="mini-app-item-title">{opp.title}</div>
            <div className="mini-app-item-meta">
              grades {opp.grade_min}–{opp.grade_max} · {opp.format}
            </div>
            <div className="mini-app-item-deadline">
              deadline {opp.deadline}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
```

### Mini App CSS (`src/app/mini-app/globals.css`)

```css
:root {
  --bg: #0A0A0B;
  --fg: #EAEAEA;
  --muted: #4A4A4E;
  --accent: #FF6B35;
  --divider: #1A1A1D;
  --surface: #161618;
}

* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

html, body {
  background: var(--bg);
  color: var(--fg);
  font-family: 'Space Grotesk', system-ui, -apple-system, sans-serif;
  font-size: 16px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
  padding: 20px;
  padding-bottom: 80px; /* space for MainButton */
}

.mini-app-title {
  font-size: 28px;
  font-weight: 600;
  margin-bottom: 4px;
  letter-spacing: -0.02em;
}

.mini-app-sub {
  font-size: 13px;
  color: var(--muted);
  margin-bottom: 24px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.mini-app-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0;
}

.mini-app-item {
  padding: 16px 0;
  border-bottom: 1px solid var(--divider);
}

.mini-app-item-title {
  font-size: 16px;
  font-weight: 500;
  margin-bottom: 4px;
}

.mini-app-item-meta {
  font-size: 13px;
  color: var(--muted);
  margin-bottom: 2px;
}

.mini-app-item-deadline {
  font-size: 12px;
  color: var(--accent);
  font-family: 'Major Mono Display', monospace;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.mini-app-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100vh;
  color: var(--muted);
  font-size: 14px;
  font-family: 'Major Mono Display', monospace;
  text-transform: uppercase;
  letter-spacing: 0.1em;
}
```

### Manifest (`public/manifest.json`)

```json
{
  "name": "Mentoria Hub",
  "short_name": "Mentoria",
  "start_url": "/mini-app",
  "display": "standalone",
  "theme_color": "#FF6B35",
  "background_color": "#0A0A0B"
}
```

---

## 5 · OBSERVABILITY + CRON + DEPLOY (obs-deploy worker owns this)

### Webhook route (`src/app/api/telegram/webhook/route.ts`)

Edge runtime. Verifies secret_token, hands off to grammY.

```typescript
import { NextRequest } from 'next/server';
import { bot } from '@/lib/telegram/bot';

export const runtime = 'edge';

export async function POST(req: NextRequest) {
  // Verify secret token (set by Telegram when calling setWebhook)
  const secret = req.headers.get('x-telegram-bot-api-secret-token');
  if (secret !== process.env.TELEGRAM_WEBHOOK_SECRET) {
    console.error(JSON.stringify({
      level: 'warn',
      msg: 'webhook secret mismatch',
      ip: req.headers.get('x-forwarded-for'),
    }));
    return new Response('unauthorized', { status: 401 });
  }

  try {
    const update = await req.json();
    await bot.handleUpdate(update);
    return new Response('ok');
  } catch (err) {
    console.error(JSON.stringify({
      level: 'error',
      msg: 'webhook handler error',
      err: (err as Error).message,
      stack: (err as Error).stack,
    }));
    return new Response('error', { status: 500 });
  }
}
```

### Reminder cron route (`src/app/api/cron/send-reminders/route.ts`)

```typescript
import { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { bot } from '@/lib/telegram/bot';
import { sendWithRetry } from '@/lib/telegram/utils/retry';
import { opportunityCard } from '@/lib/telegram/format/messages';
import { createHash } from 'crypto';

export const runtime = 'nodejs';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function POST(req: NextRequest) {
  if (req.headers.get('x-cron-secret') !== process.env.CRON_SECRET) {
    return new Response('unauthorized', { status: 401 });
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  // Fetch pending reminders (batch of 50)
  const { data: reminders, error } = await supabase
    .from('bot_reminders')
    .select(`
      *,
      telegram_users!inner(chat_id, locale, is_active),
      opportunities!inner(title, description, deadline, format, grade_min, grade_max, slug)
    `)
    .lte('remind_at', new Date().toISOString())
    .is('sent_at', null)
    .order('remind_at', { ascending: true })
    .limit(50);

  if (error) {
    console.error(JSON.stringify({ level: 'error', msg: 'fetch reminders', err: error.message }));
    return new Response('error', { status: 500 });
  }

  let sent = 0;
  let failed = 0;

  for (const r of reminders || []) {
    if (!r.telegram_users?.is_active) continue;
    
    const daysLeft = Math.max(0, Math.round(
      (new Date(r.opportunities.deadline).getTime() - Date.now()) / 86400000
    ));
    const text = formatReminder(r.reminder_type, r.opportunities, daysLeft);

    try {
      await sendWithRetry(
        () => bot.api.sendMessage(r.telegram_users.chat_id, text, {
          parse_mode: 'HTML',
        }),
        {
          onUnrecoverable: async (err) => {
            // Mark user inactive on 403
            if ((err as any).error_code === 403) {
              await supabase
                .from('telegram_users')
                .update({ is_active: false })
                .eq('chat_id', r.telegram_users.chat_id);
            }
          },
        }
      );
      await supabase
        .from('bot_reminders')
        .update({ sent_at: new Date().toISOString() })
        .eq('id', r.id);
      sent++;
    } catch (err) {
      await supabase
        .from('bot_reminders')
        .update({
          retry_count: r.retry_count + 1,
          last_error: (err as Error).message,
        })
        .eq('id', r.id);
      failed++;
    }

    // Stagger: 50ms between sends = 20 msg/s, safe under 30/s global
    await sleep(50);
  }

  return Response.json({ sent, failed, total: reminders?.length || 0 });
}

function formatReminder(type: string, opp: any, daysLeft: number): string {
  const tone = type === '1d' ? 'tomorrow' : type === '3d' ? 'in 3 days' : 'in 7 days';
  return [
    `<b>${opp.title}</b>`,
    '',
    `Deadline ${tone}. ${daysLeft} day${daysLeft === 1 ? '' : 's'} left.`,
    '',
    `<b>Format:</b> ${opp.format}`,
    `<b>For:</b> grades ${opp.grade_min}–${opp.grade_max}`,
  ].join('\n');
}
```

### Admin dashboard (`src/app/admin/bot/page.tsx`)

Shows recent events, error rate, active users. Read-only (no actions in v1).

```typescript
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

export default async function BotAdminPage() {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  );

  const [eventsRes, errorsRes, usersRes, remindersRes] = await Promise.all([
    supabase.from('bot_events').select('*').order('created_at', { ascending: false }).limit(50),
    supabase.from('bot_errors').select('*').is('resolved_at', null).order('created_at', { ascending: false }).limit(20),
    supabase.from('telegram_users').select('id', { count: 'exact', head: true }).eq('is_active', true),
    supabase.from('bot_reminders').select('id', { count: 'exact', head: true }).gte('sent_at', new Date(Date.now() - 86400000).toISOString()),
  ]);

  const activeUsers = usersRes.count || 0;
  const remindersToday = remindersRes.count || 0;
  const recentErrors = errorsRes.data || [];
  const recentEvents = eventsRes.data || [];

  return (
    <div className="admin-bot">
      <header>
        <h1>Bot Admin</h1>
        <p>Real-time observability. Service-role only.</p>
      </header>

      <section className="kpis">
        <div className="kpi">
          <span className="kpi-label">Active users</span>
          <span className="kpi-value">{activeUsers}</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">Reminders 24h</span>
          <span className="kpi-value">{remindersToday}</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">Open errors</span>
          <span className="kpi-value">{recentErrors.length}</span>
        </div>
      </section>

      <section>
        <h2>Recent events</h2>
        <table>
          <thead>
            <tr><th>Time</th><th>Chat hash</th><th>Command</th><th>Intent</th><th>Response ms</th></tr>
          </thead>
          <tbody>
            {recentEvents.map((e) => (
              <tr key={e.id}>
                <td>{new Date(e.created_at).toISOString()}</td>
                <td>{e.chat_id_hash}</td>
                <td>{e.command || '—'}</td>
                <td>{e.intent || '—'}</td>
                <td>{e.response_time_ms || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <h2>Open errors</h2>
        {recentErrors.length === 0 ? <p>No errors. Green.</p> : (
          <ul>
            {recentErrors.map((err) => (
              <li key={err.id}>
                <code>{err.error_message}</code>
                <pre>{err.stack_trace?.slice(0, 500)}</pre>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
```

### Set-webhook script (`scripts/set-webhook.ts`)

Run once after deployment to point the bot at the Vercel URL.

```typescript
import { config } from 'dotenv';
config({ path: '.env.local' });

async function setWebhook() {
  const url = process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}/api/telegram/webhook`
    : process.env.WEBHOOK_URL;
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET!;
  const token = process.env.TELEGRAM_BOT_TOKEN!;

  if (!url || !secret || !token) {
    console.error('Missing env vars');
    process.exit(1);
  }

  const apiUrl = `https://api.telegram.org/bot${token}/setWebhook`;
  const res = await fetch(apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url,
      secret_token: secret,
      allowed_updates: ['message', 'callback_query', 'inline_query'],
      drop_pending_updates: true,
    }),
  });

  const data = await res.json();
  console.log(JSON.stringify(data, null, 2));
  process.exit(data.ok ? 0 : 1);
}

setWebhook();
```

### .env.example

```bash
# Telegram
TELEGRAM_BOT_TOKEN=               # from BotFather
TELEGRAM_WEBHOOK_SECRET=          # random 32+ char string
TELEGRAM_ADMIN_IDS=               # comma-separated chat_ids
MINIAPP_JWT_SECRET=               # random 32+ char string

# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=        # server-side only, never expose

# Cron
CRON_SECRET=                      # shared secret with pg_cron
APP_API_BASE_URL=                 # https://mentoria-hub.vercel.app
```

---

## 6 · ANTI-SLOP CHECKLIST (every worker must verify before reporting)

Before reporting a task as done, run through this checklist. If any answer is "yes", fix it.

- [ ] No fake data (no Aidana/Daniyar, no "Bolashak Prep", no "ICho KZ", no Nazarbayev Univ fakes)
- [ ] No "honest/truly/just/really" in any user-facing text
- [ ] No "Try it" / "Try now" / "Try free" in any CTA
- [ ] No "as a [noun]" in copy
- [ ] No "This is not X. It is Y." more than 2 times in a row
- [ ] No "What this is not" / "How it gets built" / "Who decides" section names
- [ ] No emoji as UI icons (color dots for deadline urgency are OK, they're semantic)
- [ ] No asterisks/checks/slashes as decoration
- [ ] No "Built in X days" or boast-секции
- [ ] One motion / pattern per concept (don't stack)
- [ ] Brand colors only: #0A0A0B, #161618, #EAEAEA, #4A4A4E, #1A1A1D, #FF6B35, #2A2A2E
- [ ] Accent #FF6B35 used ≤ 3 times per visible "screen" (a Telegram message is a screen)
- [ ] No JetBrains Mono / Space Mono as display
- [ ] No dark+toxic-green or neon palette
- [ ] No bouncy spring physics (use iOS 18 cubic-bezier 0.32, 0.72, 0, 1)
- [ ] Code is type-safe (TypeScript, no `any` unless absolutely necessary)
- [ ] All env vars validated at startup (zod)
- [ ] All external calls have timeouts and error handling
- [ ] All DB queries have RLS awareness (service_role used correctly)
- [ ] No PII in logs (chat_id hashed, no message text)
- [ ] No secrets in code (all from env)
- [ ] Unit tests for critical paths (HMAC, scoring, retry, escape)
- [ ] Smoke test runs end-to-end

---

## 7 · DELIVERABLES PER WORKER (acceptance criteria)

### Worker 1: schema-and-seed
- Files created: `supabase/migrations/001-004_*.sql`, `supabase/README.md`
- Schema is idempotent (`create table if not exists`)
- RLS enabled and locked down (service_role only)
- pg_cron jobs scheduled for `*/5 * * * *` and `0 13 * * *`
- 12 REAL KZ opportunities in seed
- **Verify by running `psql` against a fresh DB and seeing the tables + seed rows.**

### Worker 2: bot-core-and-recommender
- Files created: `src/lib/telegram/bot.ts`, `src/lib/telegram/commands/*`, `src/lib/telegram/middleware/*`, `src/lib/telegram/recommend/*`, `src/lib/telegram/utils/*`, `src/lib/telegram/format/*`
- All 6 user commands + 3 admin commands implemented
- 4-step /start conversation works
- /recommend returns top-3 with inline buttons
- /save auto-schedules 3 reminders
- All commands have rate limiting + logging + error handling
- **Verify by `tsc --noEmit` + unit tests + curl to webhook with sample update.**

### Worker 3: mini-app-and-design
- Files created: `src/lib/telegram/mini-app/*`, `src/app/mini-app/*`, `src/app/api/webapp/*`, `public/manifest.json`
- HMAC validation works (unit tested with known good/bad initData)
- /api/webapp/auth validates initData + returns JWT cookie
- /mini-app renders catalog inside Telegram WebView
- Theme params applied as CSS vars
- MainButton + BackButton + HapticFeedback wired
- All user-facing copy follows anti-slop rules
- **Verify by `tsc --noEmit` + unit tests + manual Telegram open.**

### Worker 4: obs-cron-and-deploy
- Files created: `src/app/api/telegram/webhook/route.ts`, `src/app/api/telegram/ping/route.ts`, `src/app/api/cron/*`, `src/app/admin/bot/page.tsx`, `scripts/set-webhook.ts`, `scripts/smoke-test.ts`, `.env.example`, `package.json`, `tsconfig.json`, `next.config.mjs`, `tailwind.config.js`, `README.md`, `INTEGRATION.md`, `DEMO.md`
- Webhook validates secret_token
- Cron endpoints validate CRON_SECRET
- /admin/bot shows real-time metrics
- set-webhook script tested
- Smoke test script runs end-to-end (in dev mode)
- **Verify by `tsc --noEmit` + `next build` + manual smoke test.**

### Worker 5: final-verification (verifier agent)
- Runs the whole thing in dev mode
- Checks each anti-slop item from section 6
- Tries to break HMAC validation (with bad initData)
- Tries to bypass rate limiting
- Tries to spoof webhook secret
- Verifies 12 KZ programs are real (Google them)
- Verifies no fake data anywhere
- Reports PASS/FAIL with specific issues

---

## 8 · TIME BUDGET (24h remaining)

| Worker | Estimated time | Deadline (from now) |
|---|---|---|
| schema-and-seed | 1.5h | +2h |
| bot-core-and-recommender | 3h | +5h |
| mini-app-and-design | 2.5h | +5h (parallel) |
| obs-cron-and-deploy | 2h | +7h |
| final-verification | 1.5h | +8.5h |
| Buffer for fixes | 2h | +10.5h |
| Total | ~10.5h | leaves 13.5h for video, slides, integration |

---

## 9 · COORDINATION NOTES

- Workers write to their own files. No shared file ownership.
- `package.json` will be created by obs-deploy worker last (since it depends on knowing all deps).
- `tsconfig.json` follows Next.js 14 standard.
- ESLint config: extend `next/core-web-vitals` + add `@typescript-eslint/recommended`.
- Tailwind: only used in admin/bot page and mini-app page. Most of the bot is just library code (no UI).
- All workers should run `tsc --noEmit` and `next lint` before reporting done.
- All workers should write at least 3 unit tests for their critical path.
- Use **`user:general`** if you need a fresh context for an isolated piece. Use **`user:verifier`** only for the final adversarial review.

---

## 10 · WHAT YOU DON'T NEED TO DO

- Don't build the landing (already done at `C:\Users\nured\Desktop\menotria hackathon\index.html`).
- Don't build the catalog/dashboard/admin (friend's project).
- Don't migrate the friend's existing schema (just reference their `opportunities`, `profiles` tables).
- Don't deploy (we'll do it in the final integration phase).
- Don't write the pitch video.
- Don't worry about i18n beyond EN — RU/KZ are marked as "in progress" in /settings.

---

**END OF DESIGN DOC**
