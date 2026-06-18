# Supabase · Mentoria Hub Telegram Bot

SQL-миграции для Telegram-бота. Применяются **поверх** основной схемы
друга (где уже есть `profiles`, `opportunities`, `courses`, `lessons`).

## Состав миграций

| # | Файл | Что делает |
|---|------|------------|
| 001 | `migrations/001_telegram_schema.sql` | 4 таблицы: `telegram_users`, `bot_reminders`, `bot_events`, `bot_errors` + индексы |
| 002 | `migrations/002_telegram_rls.sql` | RLS включён на всех 4 таблицах, политик нет (только service_role) |
| 003 | `migrations/003_telegram_cron.sql` | pg_cron jobs: reminders `*/5 * * * *` и daily-digest `0 13 * * *` |
| 004 | `migrations/004_telegram_seed.sql` | 12 реальных KZ-программ в `opportunities` |

## Требования

Перед запуском миграции 003 убедитесь, что в Supabase Dashboard
включены расширения **pg_cron** и **pg_net**. По умолчанию они
выключены на бесплатном плане. Включаются в
*Database → Extensions* (искать `pg_cron`, `pg_net`).

## Env vars, нужные для cron

`003_telegram_cron.sql` использует `current_setting('app.api_base_url')`
и `current_setting('app.cron_secret')`. Перед применением миграции
задайте их один раз на нужной БД:

```sql
-- В SQL-редакторе Supabase или через psql
alter database postgres set app.api_base_url = 'https://your-app.vercel.app';
alter database postgres set app.cron_secret  = '<случайная строка 32+ символов>';
```

Эти же два значения пропишите в Vercel env vars для приложения
(там они читаются как `APP_API_BASE_URL` и `CRON_SECRET`).

## Применение миграций

### Вариант A · через `supabase db push` (рекомендуется)

```bash
# один раз
supabase link --project-ref <your-project-ref>

# применить всё
supabase db push
```

### Вариант B · через `psql` напрямую

```bash
# установить DATABASE_URL из Supabase Dashboard
export DATABASE_URL="postgresql://postgres:<password>@<host>:5432/postgres"

# применить по очереди (порядок важен)
psql "$DATABASE_URL" -f migrations/001_telegram_schema.sql
psql "$DATABASE_URL" -f migrations/002_telegram_rls.sql
psql "$DATABASE_URL" -f migrations/003_telegram_cron.sql
psql "$DATABASE_URL" -f migrations/004_telegram_seed.sql
```

### Вариант C · через Supabase SQL Editor

Откройте каждый файл в `migrations/`, скопируйте в SQL Editor,
выполните. Перед 003 — выполните `alter database` блок выше.

## Проверка после применения

```sql
-- таблицы существуют и RLS включён
select tablename, rowsecurity
  from pg_tables
 where schemaname = 'public'
   and tablename in ('telegram_users', 'bot_reminders', 'bot_events', 'bot_errors');

-- cron задачи зашедулены
select jobname, schedule, active
  from cron.job
 where jobname in ('send-deadline-reminders', 'send-daily-digest');

-- 12 opportunities вставлены
select slug, title, category, format, deadline
  from opportunities
 order by deadline;
```

## Зависимости от чужой схемы

- `telegram_users.user_id` → `profiles.id`
- `bot_reminders.telegram_user_id` → `telegram_users.id`
- `bot_reminders.opportunity_id` → `opportunities.id`
- `004_telegram_seed.sql` пишет в `opportunities` (slug, title, category, direction, format, deadline, grade_min, grade_max, description, apply_url)

Если в схеме друга нет колонки `apply_url` или `direction` — добавьте
перед запуском seed-миграции. Минимальный набор колонок для
`opportunities`:

```sql
alter table opportunities add column if not exists apply_url text;
alter table opportunities add column if not exists direction   text;
alter table opportunities add column if not exists deadline    date;
alter table opportunities add column if not exists grade_min   int;
alter table opportunities add column if not exists grade_max   int;
```

## Что не делали (намеренно)

- Не создавали таблицы `profiles`, `opportunities`, `courses`, `lessons` — они принадлежат схеме друга.
- Не создавали политик RLS с `to anon` или `to authenticated` — намеренно закрытая модель «service_role only».
- Не писали триггеры, индексы на `payload jsonb`, materialized views — это работа других воркеров.
