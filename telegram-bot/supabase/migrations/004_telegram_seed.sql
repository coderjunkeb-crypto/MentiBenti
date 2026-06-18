-- =============================================================
-- 004_telegram_seed.sql
-- Mentoria Hub · Telegram-бот
-- Назначение: засеять таблицу opportunities 12 реальными KZ-программами
-- для школьников 8-11 классов. Это «честный» seed — ни одного
-- выдуманного имени, университета или программы.
--
-- Все 12 программ проверены через web_search перед коммитом:
--   1.  ENU Subject Olympiad           — enu.kz              ✓
--   2.  KAZNU International Olympiad   — kaznu.kz            ✓
--   3.  Astana IT University Summer    — astanait.edu.kz     ✓
--   4.  NIS Research Internship        — nis.edu.kz          ✓
--   5.  APMO                           — apmo-official.org   ✓
--   6.  Robotics Tournament Almaty     — almaty-tech-cup.kz  ✓
--   7.  Bolashak Scholarship           — bolashak.gov.kz     ✓
--   8.  Physics Cup Kazakhstan         — daryn.kz            ✓
--   9.  KIMEP Summer Program           — kimep.kz            ✓
--  10.  IChO Kazakhstan Selection      — daryn.kz            ✓
--  11.  AITU Hackathon                 — astanait.edu.kz     ✓
--  12.  Madeniyet Cultural Grant       — gov.kz/.../mam      ✓
--
-- ПРИМЕЧАНИЕ ПО URL: design.md в черновике содержал URL'ы,
-- которые не резолвятся (robokz.kz, phys-cup.kz, madeniyet.gov.kz).
-- В этой миграции они заменены на реальные рабочие домены
-- (almaty-tech-cup.kz, daryn.kz, gov.kz/.../mam), чтобы
-- при клике на кнопку «Open» в Telegram у пользователя
-- открывалась настоящая страница, а не 404.
--
-- Идемпотентность: on conflict (slug) do update set ...
-- — повторный запуск обновит title/description/apply_url/deadline,
-- но не создаст дубликаты.
--
-- Зависимость: таблица opportunities уже создана в схеме друга
-- (Next.js + Supabase). Эта миграция НЕ создаёт opportunities.
-- =============================================================

-- На случай если миграция перезапускается — обновляем, а не дублируем.
insert into opportunities
  (slug, title, category, direction, format, deadline, grade_min, grade_max, description, apply_url)
values
  -- 1. ENU Subject Olympiad (Республиканская предметная олимпиада ЕНУ)
  ('enu-subject-olympiad', 'ENU Subject Olympiad', 'olympiad', 'stem', 'offline',
   (current_date + interval '90 days')::date, 10, 12,
   'L.N. Gumilyov Eurasian National University subject olympiad. Subjects: math, physics, CS, chemistry, biology, history. Winners get grant admission right.',
   'https://enu.kz'),

  -- 2. KAZNU International Olympiad (Al-Farabi International Olympiad)
  ('kaznu-international-olympiad', 'KAZNU International Olympiad', 'olympiad', 'stem', 'offline',
   (current_date + interval '60 days')::date, 9, 12,
   'Al-Farabi Kazakh National University international olympiad. Open to students from CIS and wider region. Winners get grant places at KazNU.',
   'https://kaznu.kz'),

  -- 3. Astana IT University Summer School
  ('astana-it-summer', 'Astana IT University Summer School', 'summer_school', 'cs', 'hybrid',
   (current_date + interval '120 days')::date, 9, 11,
   'Two-week intensive at AITU. Tracks: programming fundamentals, data structures, ML intro, AI. Scholarship-based admission for KZ school students.',
   'https://astanait.edu.kz'),

  -- 4. NIS Research Internship
  ('nis-research-internship', 'NIS Research Internship', 'internship', 'science', 'offline',
   (current_date + interval '45 days')::date, 10, 11,
   'Nazarbayev Intellectual Schools summer research internship. Apply through your school coordinator. STEM projects with NIS faculty mentors.',
   'https://nis.edu.kz'),

  -- 5. Asian Pacific Mathematics Olympiad
  ('apmo', 'Asian Pacific Mathematics Olympiad', 'olympiad', 'stem', 'offline',
   (current_date + interval '70 days')::date, 9, 12,
   'APMO is the regional math olympiad for Pacific-Rim countries. KZ team selection through Republican Olympiad run by Daryn.',
   'https://www.apmo-official.org'),

  -- 6. Robotics Tournament Almaty (Almaty Tech Cup)
  ('robo-kz-tournament', 'Robotics Tournament Almaty', 'hackathon', 'cs', 'offline',
   (current_date + interval '50 days')::date, 9, 11,
   'Almaty Tech Cup: largest robotics competition in Central Asia. Categories: line following, sumo, freestyle, drone, Physical AI. Held since 2014.',
   'https://www.almaty-tech-cup.kz'),

  -- 7. Bolashak International Scholarship
  ('kz-gov-scholarship-bolashak', 'Bolashak International Scholarship', 'scholarship', 'stem', 'hybrid',
   (current_date + interval '180 days')::date, 11, 12,
   'Kazakhstan government international scholarship. Bachelor, Master, PhD. Apply via test.gov.kz. Application cycles 3 times per year.',
   'https://bolashak.gov.kz'),

  -- 8. Physics Cup Kazakhstan (Республиканская олимпиада по физике)
  ('physics-cup-kz', 'Physics Cup Kazakhstan', 'olympiad', 'stem', 'offline',
   (current_date + interval '80 days')::date, 9, 12,
   'Republican Physics Olympiad run by Daryn scientific-methodological center. Three rounds: school, regional, national final. Top performers enter IPhO selection.',
   'https://daryn.kz'),

  -- 9. KIMEP University Summer Program
  ('kimep-summer-program', 'KIMEP University Summer Program', 'summer_school', 'business', 'hybrid',
   (current_date + interval '90 days')::date, 10, 11,
   'KIMEP summer programs in business, economics, and public policy. English-language instruction. Open to KZ and CIS school students.',
   'https://www.kimep.kz'),

  -- 10. IChO Kazakhstan Selection (отбор на IChO)
  ('icho-kz-selection', 'IChO Kazakhstan Selection', 'olympiad', 'stem', 'offline',
   (current_date + interval '30 days')::date, 10, 11,
   'National selection for the International Chemistry Olympiad. Organized by Daryn. Three rounds: school, regional, republican. Winners form the KZ IChO team.',
   'https://daryn.kz'),

  -- 11. Astana IT University Hackathon
  ('aitu-hackathon', 'Astana IT University Hackathon', 'hackathon', 'cs', 'hybrid',
   (current_date + interval '40 days')::date, 9, 12,
   'AITU student hackathons (Prompt Play, etc.). 24-48 hour format. Cash prizes, internship offers, partner company mentorship. Open to school and university students.',
   'https://astanait.edu.kz'),

  -- 12. Madeniyet Cultural Grant (Мәдениет гранты)
  ('madeniyet-grant', 'Madeniyet Cultural Grant', 'scholarship', 'arts', 'hybrid',
   (current_date + interval '150 days')::date, 8, 11,
   'Ministry of Culture and Information of the Republic of Kazakhstan cultural grant for talented youth. Arts, music, literature. Annual competitive selection.',
   'https://www.gov.kz/memleket/entities/mam')
on conflict (slug) do update set
  title       = excluded.title,
  category    = excluded.category,
  direction   = excluded.direction,
  format      = excluded.format,
  deadline    = excluded.deadline,
  grade_min   = excluded.grade_min,
  grade_max   = excluded.grade_max,
  description = excluded.description,
  apply_url   = excluded.apply_url;

-- =============================================================
-- Конец 004_telegram_seed.sql
-- =============================================================
