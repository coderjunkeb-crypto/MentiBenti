-- =============================================================
-- 002_telegram_rls.sql
-- Mentoria Hub · Telegram-бот
-- Назначение: включить RLS на всех telegram_* таблицах.
--
-- Стратегия безопасности: «закрыто по умолчанию».
-- - anon и authenticated клиенты НЕ должны иметь доступа.
-- - Доступ только через service_role (используется бот-сервером
--   в защищённом контексте, на Vercel).
-- - service_role автоматически обходит RLS в Supabase.
-- - Даже если anon-ключ утечёт, бот-данные останутся защищены.
--
-- Идемпотентность: включение RLS идемпотентно. Если RLS уже
-- включён, повторный ALTER не падает (в Supabase/PostgreSQL
-- enable row level security — повторяемая операция).
-- =============================================================

-- Включаем RLS на всех четырёх таблицах
alter table telegram_users enable row level security;
alter table bot_reminders  enable row level security;
alter table bot_events     enable row level security;
alter table bot_errors     enable row level security;

-- Сознательно НЕ создаём публичных политик.
-- Доступ имеют:
--   1. service_role  (PostgreSQL BYPASSRLS = on, обходит RLS) — основной путь.
--   2. postgres      (supabase owner) — для миграций и обслуживания.
--   3. anon / authenticated — НЕ имеют ни одной политики → запросы возвращают 0 строк.
--
-- Если позже потребуется публичный Mini App-эндпоинт с анонимным доступом
-- (например, /api/catalog для предпросмотра без авторизации), создайте
-- отдельные SECURITY DEFINER функции и GRANT к ним, а НЕ открывайте
-- прямой SELECT на таблицы. Это сохранит принцип «service_role only».

-- =============================================================
-- Конец 002_telegram_rls.sql
-- =============================================================
