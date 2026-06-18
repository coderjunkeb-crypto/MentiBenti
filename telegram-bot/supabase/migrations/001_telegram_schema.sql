-- =============================================================
-- 001_telegram_schema.sql
-- Mentoria Hub · Telegram-бот
-- Назначение: таблицы для хранения состояния пользователей бота,
-- очереди напоминаний, журнала событий и ошибок.
--
-- Применяется поверх существующей схемы друга (Next.js + Supabase),
-- где уже есть: profiles, opportunities, courses, lessons.
-- Эти таблицы МЫ НЕ СОЗДАЁМ — только ссылаемся через FK.
--
-- Идемпотентность: create table if not exists — повторный запуск
-- миграции безопасен. FK добавляются через DO-блоки, чтобы
-- повторный запуск не падал.
-- =============================================================

-- Расширение для gen_random_uuid() (pgcrypto — стандарт Supabase)
create extension if not exists pgcrypto;

-- =============================================================
-- 1. telegram_users
-- Одна строка = один Telegram-пользователь, который когда-либо
-- писал боту. chat_id — это уникальный Telegram ID чата (signed bigint).
-- user_id — опциональная связь с profile в основном приложении друга.
-- =============================================================
create table if not exists telegram_users (
  id uuid primary key default gen_random_uuid(),
  chat_id bigint unique not null,
  user_id uuid references profiles(id) on delete set null,
  username text,
  first_name text,
  locale text default 'en' check (locale in ('en', 'ru', 'kz')),
  grade int check (grade between 8 and 12),
  interests text[] default '{}',           -- ['stem','business','cs',...]
  format_pref text,                         -- 'online' | 'offline' | 'hybrid'
  goals text,
  timezone text default 'Asia/Almaty',
  reminder_offsets int[] default '{7,3,1}', -- дни до дедлайна для напоминаний
  onboarding_state text default 'new' check (onboarding_state in
    ('new', 'awaiting_grade', 'awaiting_interests', 'awaiting_format', 'completed', 'blocked')),
  is_admin boolean default false,
  is_active boolean default true,
  last_seen_at timestamptz default now(),
  created_at timestamptz default now()
);

-- Основной индекс — поиск по chat_id (каждое входящее обновление Telegram).
create index if not exists telegram_users_chat_id_idx
  on telegram_users(chat_id);

-- Частичный индекс для быстрого дайджеста активных пользователей.
create index if not exists telegram_users_active_idx
  on telegram_users(is_active) where is_active;

-- =============================================================
-- 2. bot_reminders
-- Очередь напоминаний о дедлайнах. Планируется при /save,
-- отправляется кроном каждые 5 минут. После отправки sent_at
-- заполняется, чтобы cron повторно не слал.
-- =============================================================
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

-- Очередь для cron: «что пора слать прямо сейчас».
-- Частичный индекс — не индексируем уже отправленные, их не трогаем.
create index if not exists bot_reminders_pending_idx
  on bot_reminders(remind_at) where sent_at is null;

-- Индекс по пользователю — для личного кабинета «что я сохранил».
create index if not exists bot_reminders_user_idx
  on bot_reminders(telegram_user_id);

-- =============================================================
-- 3. bot_events
-- Журнал всех взаимодействий. PII (chat_id) хешируется перед записью —
-- сырой chat_id в логах не хранится. Используется для /stats и
-- пост-инцидентного анализа.
-- =============================================================
create table if not exists bot_events (
  id uuid primary key default gen_random_uuid(),
  chat_id_hash text not null,           -- sha256(chat_id)[:8], не сырой PII
  command text,
  intent text,
  payload jsonb,
  response_time_ms int,
  error_code text,
  created_at timestamptz default now()
);

-- Свежие события первыми — типичный запрос «что было за последний час».
create index if not exists bot_events_created_at_idx
  on bot_events(created_at desc);

-- Группировка по пользователю (хешу) для воронок.
create index if not exists bot_events_chat_hash_idx
  on bot_events(chat_id_hash);

-- =============================================================
-- 4. bot_errors
-- Dead-letter queue для нештатных ситуаций. resolved_at пуст,
-- пока инженер не разобрал ошибку. Частичный индекс — «открытые».
-- =============================================================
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

-- Партициальный индекс: «открытые ошибки, новые сверху» — основной запрос /admin/bot.
create index if not exists bot_errors_unresolved_idx
  on bot_errors(created_at desc) where resolved_at is null;

-- =============================================================
-- Конец 001_telegram_schema.sql
-- =============================================================
