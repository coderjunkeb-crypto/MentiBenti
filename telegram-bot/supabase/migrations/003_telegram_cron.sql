-- =============================================================
-- 003_telegram_cron.sql
-- Mentoria Hub · Telegram-бот
-- Назначение: настроить периодические задачи в pg_cron,
-- которые дёргают HTTP-эндпоинты приложения на Vercel.
--
-- Две задачи:
--   1. send-deadline-reminders — каждые 5 минут отправляет
--      напоминания 7d/3d/1d из таблицы bot_reminders.
--   2. send-daily-digest — каждый день в 13:00 UTC (18:00 Алматы)
--      рассылает сводку по дедлайнам на ближайшие 14 дней.
--
-- Перед запуском ОБЯЗАТЕЛЬНО настроить параметры:
--   alter database postgres set app.api_base_url  = 'https://...vercel.app';
--   alter database postgres set app.cron_secret   = '<длинный random>';
-- Без них current_setting(...) упадёт с ошибкой.
--
-- Идемпотентность: сначала удаляем задачи с теми же именами,
-- потом создаём заново. Повторный запуск миграции безопасен.
-- =============================================================

-- Расширения. pg_cron — планировщик, pg_net — асинхронный HTTP из БД.
-- В Supabase оба доступны, create extension if not exists безопасен.
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Снимаем предыдущие версии задач (если миграция перезапускается).
-- DELETE + cron.schedule — единственный надёжно-идемпотентный паттерн,
-- потому что cron.schedule не имеет «upsert» по jobname.
delete from cron.job
 where jobname in ('send-deadline-reminders', 'send-daily-digest');

-- =============================================================
-- 1. Рассылка напоминаний о дедлайнах
--    Cron-выражение: */5 * * * * — каждые 5 минут.
--    Тело запроса — просто триггер; сама логика выбора
--    reminder'ов и отправки лежит в /api/cron/send-reminders.
-- =============================================================
select cron.schedule(
  'send-deadline-reminders',
  '*/5 * * * *',
  $$
  select net.http_post(
    url     := current_setting('app.api_base_url') || '/api/cron/send-reminders',
    headers := jsonb_build_object(
      'Content-Type',  'application/json',
      'X-Cron-Secret', current_setting('app.cron_secret')
    ),
    body    := jsonb_build_object('trigger', 'pg_cron', 'at', now())
  );
  $$
);

-- =============================================================
-- 2. Ежедневный дайджест в 18:00 Алматы (13:00 UTC, +5 фиксировано с 2024)
--    Cron-выражение: 0 13 * * * — каждый день, минута=0, час=13 UTC.
-- =============================================================
select cron.schedule(
  'send-daily-digest',
  '0 13 * * *',
  $$
  select net.http_post(
    url     := current_setting('app.api_base_url') || '/api/cron/daily-digest',
    headers := jsonb_build_object(
      'Content-Type',  'application/json',
      'X-Cron-Secret', current_setting('app.cron_secret')
    ),
    body    := jsonb_build_object('trigger', 'pg_cron', 'at', now())
  );
  $$
);

-- =============================================================
-- Проверочные SELECT'ы для ручной верификации после применения миграции.
-- Закомментированы по умолчанию, чтобы не шуметь в логах миграции.
-- Раскомментируйте для отладки:
--
--   select jobname, schedule, active from cron.job
--    where jobname in ('send-deadline-reminders', 'send-daily-digest');
-- =============================================================

-- =============================================================
-- Конец 003_telegram_cron.sql
-- =============================================================
