insert into media_items (id, type, tmdb_id, title, original_title, slug, overview, release_date, rating, vote_count, rating_imdb, vote_count_imdb, popularity, trending_score, trending_rank, trending_updated_at, original_language, origin_countries)
values
  ('00000000-0000-4000-8000-000000000001', 'movie', 900001, 'Тестовий фільм', 'Test Movie', 'test-movie', 'Фільм, що вийшов тридцять днів тому.', now() - interval '30 days', 7.8, 1200, 7.9, 45000, 120, 90, 1, now(), 'en', '["US"]'),
  ('00000000-0000-4000-8000-000000000002', 'movie', 900002, 'Майбутній фільм', 'Upcoming Movie', 'upcoming-movie', 'Фільм, що вийде за два тижні.', now() + interval '14 days', 0, 0, null, null, 80, 60, 3, now(), 'en', '["US"]'),
  ('00000000-0000-4000-8000-000000000003', 'show', 900001, 'Тестовий серіал', 'Test Show', 'test-show', 'Серіал із серіями, що вже вийшли, і тими, що ще ні.', now() - interval '60 days', 8.2, 900, 8.4, 30000, 150, 95, 2, now(), 'en', '["US"]')
on conflict do nothing;

insert into media_stats (media_item_id, watchers_count, total_watchers, ratingo_score, quality_score, popularity_score, freshness_score)
select id, 100, 5000, 76, 78, 70, 80 from media_items where tmdb_id in (900001, 900002)
on conflict do nothing;

insert into movies (media_item_id, runtime, status, theatrical_release_date, digital_release_date, is_now_playing)
values
  ('00000000-0000-4000-8000-000000000001', 118, 'Released', now() - interval '30 days', now() - interval '3 days', true),
  ('00000000-0000-4000-8000-000000000002', 104, 'Post Production', now() + interval '14 days', null, false)
on conflict do nothing;

insert into shows (id, media_item_id, total_seasons, total_episodes, status, last_air_date, next_air_date)
values ('00000000-0000-4000-8000-000000000013', '00000000-0000-4000-8000-000000000003', 1, 4, 'Returning Series', now() - interval '4 days', now() + interval '3 days')
on conflict do nothing;

insert into seasons (id, show_id, number, name, air_date, episode_count)
values ('00000000-0000-4000-8000-000000000023', '00000000-0000-4000-8000-000000000013', 1, 'Сезон 1', now() - interval '18 days', 4)
on conflict do nothing;

insert into episodes (season_id, show_id, number, title, air_date, runtime, air_date_day_only)
values
  ('00000000-0000-4000-8000-000000000023', '00000000-0000-4000-8000-000000000013', 1, 'Перша серія', now() - interval '11 days', 48, false),
  ('00000000-0000-4000-8000-000000000023', '00000000-0000-4000-8000-000000000013', 2, 'Друга серія', now() - interval '4 days', 50, false),
  ('00000000-0000-4000-8000-000000000023', '00000000-0000-4000-8000-000000000013', 3, 'Серія, що ще не вийшла', now() + interval '3 days', 49, false),
  ('00000000-0000-4000-8000-000000000023', '00000000-0000-4000-8000-000000000013', 4, 'Серія без дати', null, null, null)
on conflict do nothing;

insert into media_catalog_evaluations (media_item_id, status, reasons, relevance_score, policy_version, evaluated_at, context)
select item.id, 'eligible', '{ALLOWED_COUNTRY}', 80, policy.version, now(), context
from media_items item
cross join (select version from catalog_policies where is_active) policy
cross join unnest(enum_range(null::evaluation_context)) context
where item.tmdb_id in (900001, 900002)
on conflict do nothing;
