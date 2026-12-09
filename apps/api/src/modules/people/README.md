# People module

Person pages and following people (issue #354, with #87). Backend first; the storefront comes later and only consumes the endpoints below.

## What the viewer gets

1. On a title page, cast avatars and crew names link to a person page.
2. The person page shows photo, bio (Ukrainian, or English with a label when there is no Ukrainian bio), dates, known-for department, a "Coming up" block, "Known for" (top 12), and the filmography as one card per title with role tabs and counts.
3. Follow a person, optionally only for some roles (as actor, director, writer, creator).
4. Once a day Ratingo re-checks followed people. A new project on an upcoming or just-released title becomes one event and one in-app notification per title, however many followed people are in it.
5. "Seen N of M" per role with a "next one to watch", and "Coming up from people you follow".
6. The same events feed the home block "what changed since your last visit" (#624).

Only real TMDB data. Nothing is invented: no bio means no bio block, no date means "TBA".

## Decisions (agreed 2026-12-09)

- URL is `/people/{tmdbId}-{slug}`; the API is keyed by `tmdbId` only.
- Seen = movies `completed`; shows `completed` or `caught_up`; `watching` is reported separately as in progress. Only titles in our catalog can count, so progress returns `inCatalog` next to `total`.
- An `announced` event needs all of: not in the person's baseline (the first full sync never alerts); release date in the future, within the last 30 days, or missing; a missing date keeps the event only after the title is imported and its catalog status is pre-release; not adult, not a talk/news "Self" appearance, TV acting needs at least 2 episodes unless the show has not aired.
- Role toggles on a follow default to all roles (`notify_groups` null).
- Unknown upcoming titles of followed people are imported automatically, at most 5 per person per run.
- Titles the catalog policy marks ineligible produce no notification and no feed entry.
- Adult people (`is_adult`) are not served: 404 `PERSON_NOT_FOUND` on both public endpoints.
- v2 `released` is not sent when the user already has a release subscription on that title.
- Person search and import are v2; until then people enter only through titles we hold.
- Filmographies are stored for viewed and followed people; rows of people nobody follows and nobody viewed for 45 days are evicted. Watch the table size.
- Auto-adding new titles to "Want to watch" is not in v1.
- Notifications are in-app only, one per title, no digest.

## Data model

All tables are new except two small changes to `user_notifications`.

`people`

- `id uuid pk`, `tmdb_id int not null unique`, `imdb_id text`
- `name text not null`, `also_known_as text[]`, `profile_path text`, `known_for_department text`
- `biography text`, `biography_language text`, `birthday date`, `deathday date`, `place_of_birth text`, `gender smallint`, `popularity double precision`, `is_adult boolean not null default false`, `external_ids jsonb`
- Sync state: `details_synced_at`, `credits_synced_at`, `baseline_at`, `tmdb_gone_at` (a TMDB 404 is a result, not an error), `sync_fail_count int not null default 0`, `sync_retry_at`, `sync_version smallint not null default 0`
- `created_at`, `updated_at`
- No stored slug; it is derived from `name`.

`person_credits` (one row per person and title)

- `id uuid pk`, `person_id → people on delete cascade`
- `media_type media_type not null`, `title_tmdb_id int not null`
- `credit_groups text[] not null` (`acting | directing | writing | creator`), `jobs text[]`, `character text`
- `title text not null`, `original_title text`, `poster_path text`, `release_date date`, `episode_count int`, `billing_order int`, `genre_ids int[]`
- `vote_count int`, `vote_average double precision`, `popularity double precision` (null = unknown, never 0)
- `known_for_rank smallint` (1..12 or null), `is_baseline boolean not null default false`, `first_seen_at timestamp not null default now()`
- Unique `(person_id, media_type, title_tmdb_id)`; index `(person_id, release_date, id)`; index `(media_type, title_tmdb_id)`
- No `media_item_id`: reads join `media_items` on `(type, tmdb_id)` and filter soft-deleted and not-ready titles. Title status comes from that join, never from TMDB person data.

`user_person_follows`

- `id uuid pk`, `user_id → users cascade`, `person_id → people cascade`, `notify_groups text[]` (null = all), `created_at not null default now()`
- Unique `(user_id, person_id)`; index `(person_id)`

`person_work_events` (global, written once; the ledger that prevents duplicate alerts)

- `id uuid pk`, `person_id → people cascade`, `media_type`, `title_tmdb_id`
- `kind text not null` (`announced` in v1; `date_set`, `released` in v2), `dedupe_key text not null default ''` (empty for `announced`, the date for v2 kinds)
- Snapshot: `credit_groups text[]`, `jobs text[]`, `character`, `title`, `poster_path`, `release_date`, `title_status`
- `occurred_at timestamp not null` (business time from `CLOCK_PORT`), `notified_at timestamp` (claim marker)
- Unique `(person_id, media_type, title_tmdb_id, kind, dedupe_key)`; indexes `(occurred_at)` and `(media_type, title_tmdb_id)`
- The cleanup job never deletes events, so a re-added credit never alerts twice.

Changes to existing objects

- `user_notifications.subscription_id` becomes nullable.
- `subscription_trigger` gets `person_new_work`. It must not become subscribable: split the subscribable trigger list from the notification trigger list (`SubscribeDto` uses `Object.values(SUBSCRIPTION_TRIGGER)` today).
- Person notifications carry the constant payload `{"workKind":"announced"}`: the dedupe index includes `payload`, and NULLs are distinct.

## Ingestion

- **Stubs from title sync.** After a title is persisted, upsert `(tmdb_id, name, profile_path)` for its credits with `COALESCE`, no TMDB call. A one-time DB-only job backfills stubs from existing `media_items.credits`.
- **One TMDB call per person:** `/person/{id}?append_to_response=combined_credits,translations,external_ids` in `DEFAULT_LANGUAGE`; the English bio comes from `translations`.
- **Interactive mode** (first view of a stub): no retries, about 4 s timeout; on 429 or timeout serve the stub and enqueue `sync-person`. **Background mode** (queue jobs): the existing TMDB retry config.
- **Refresh:** viewed and older than 7 days → serve stale, enqueue a refresh. Followed → daily `sync-followed-people` dispatcher on the ingestion queue, item jobs `sync-person` on `BACKFILL_QUEUE`, jobId `sync-person_{tmdbId}_{utcDay}`.
- **Credit diff** in one transaction: insert new, update changed, delete removed. The first full sync marks everything `is_baseline` and sets `baseline_at`.
- A failed enrichment sets `sync_retry_at` with backoff; the dispatcher skips rows whose retry time is in the future and logs one `warn` summary per run.
- Cleanup: weekly, drop `person_credits` of people nobody follows whose `credits_synced_at` is older than 45 days; never touch events.

## API

Public, cacheable (no user state; `Cache-Control` is sent on 200 responses only):

- `GET people/:tmdbId` → profile (`tmdbId`, `slug` derived from the name, `name`, `profile` image, `biography` + `biographyLanguage`, `birthday`, `deathday`, `placeOfBirth`, `knownForDepartment`), `comingUp` (≤ 6: future-dated credits, soonest first, then undated credits outside the baseline), `knownFor` (≤ 12 by `known_for_rank`), `groups [{ group, total, movies, shows, upcoming }]` (only groups that have credits), `defaultGroup` (the `known_for_department` group, else the largest group, else null), the first 24 `credits` of that group newest first, `hasMore`. Unknown id → 404 `PERSON_NOT_FOUND` without a TMDB call. The stored person is refreshed through `PERSON_ENRICHMENT_PORT` on every view; if the refresh fails the stored data is served.
- `GET people/:tmdbId/credits?group=&type=&decade=&upcoming=&sort=&limit=&offset=` → `{ group, items, hasMore }`; `group` ∈ acting, directing, writing, creator (default: `defaultGroup`); `type` ∈ movie, show; `decade` is any year in the wanted decade and drops undated credits; `upcoming=true` keeps future-dated and undated non-baseline credits; `sort` ∈ newest (default), oldest, top (votes); `limit` ≤ 48 (default 24); `offset` ≤ 5000; undated last in every sort; order always ends with the credit `id`.
- A credit has `mediaType`, `tmdbId`, `title`, `poster`, `releaseDate` (null = TBA), `creditGroups`, `jobs`, `character`, `episodeCount`, `voteCount`, `voteAverage`, `isUpcoming`, `status` and `media: { id, slug, stats } | null`. `media` and `status` come from the catalog title joined on `(type, tmdb_id)` and are null when the title is missing, soft-deleted or not ready.

Per user (`JwtAuthGuard`, never cached):

- `PUT me/people/:tmdbId/follow` body `{ notifyGroups? }`, `DELETE me/people/:tmdbId/follow`
- `GET me/people`, `GET me/people/ids`, `GET me/people/:tmdbId/progress`, `GET me/people/upcoming`, `GET me/people/events?since=&limit=`
- `GET me/notifications` items gain `people[]` (≤ 3) and `peopleCount`.

## Cloud Ratingo and Self-host Ratingo

Everything works with the TMDB key alone. The daily job has no `requiredEnv`. A self-host with 20 followed people makes about 20 TMDB calls a day; Cloud with 10k followed people uses about 17 minutes of the TMDB backfill limiter.

## Delivery

Waves, each piece in its own session and branch, merged into `feat/people-354`:

1. F0-DB (migration, schema, trigger split) · F0 skeleton (ports, DTO shells, module) · A (TMDB `getPerson`) · B (domain core) · H (catalog slug and writers)
2. C (read side and public API) · E (follows, progress, upcoming) · S (person sync, stubs, daily job, cleanup)
3. F1 (event writing and auto-import)
4. N (notifications)
5. Integration, contracts, e2e, review
