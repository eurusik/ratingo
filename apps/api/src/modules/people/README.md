# People module

Person pages and following people (issue #354, with #87). Backend first; the storefront comes later and only consumes the endpoints below.

## What the viewer gets

1. On a title page, cast avatars and crew names link to a person page.
2. The person page shows photo, bio (Ukrainian from TMDB, else the intro of the Ukrainian Wikipedia article with a «Вікіпедія» link, else English with a label), dates, known-for department, a "Coming up" block, "Known for" (top 12), and the filmography as one card per title with role tabs and counts.
3. Follow a person, optionally only for some roles (as actor, director, writer, creator).
4. Once a day Ratingo re-checks followed people. A new project on an upcoming or just-released title becomes one event and one in-app notification per title, however many followed people are in it.
5. "Seen N of M" per role with a "next one to watch", and "Coming up from people you follow".
6. The same events feed the home block "what changed since your last visit" (#624).

Only real TMDB data, plus Ukrainian Wikipedia intros for bios. Nothing is invented or machine-translated: no bio means no bio block, no date means "TBA".

## Decisions (agreed 2026-12-09)

- URL is `/people/{tmdbId}-{slug}`; the API is keyed by `tmdbId` only.
- Seen = movies `completed`; shows `completed` or `caught_up`; `watching` is reported separately as in progress. Only titles in our catalog can count, so progress returns `inCatalog` next to `total`.
- An `announced` event needs all of: not in the person's baseline (the first full sync never alerts); release date in the future, within the last 30 days, or missing, or a show whose next season or episode is announced in the catalog; a missing date keeps the event only after the title is imported and its catalog status is pre-release; not adult, not a talk/news "Self" appearance, TV acting needs at least 2 episodes unless the show has not aired.
- One "upcoming" rule for display, used by the person page (`comingUp`, `upcoming` counts, `upcoming=true`) and by follows (`me/people/upcoming`, `nextUpcoming`): a dated credit is upcoming when `release_date > today` (UTC day, `utcDayOf`); an undated credit is upcoming when it is not in the baseline, or when the catalog title's status is pre-release (`isPreReleaseCatalogStatus`). A title releasing today is already released. The domain predicate is `isUpcomingCredit` and its SQL twin is `upcomingCreditCondition`; any query that uses the twin joins `movies` and `shows` for the status.
- Role toggles on a follow default to all roles (`notify_groups` null) for a new follow. A repeated `PUT` without `notifyGroups` (no body, `{}`) keeps the roles of an existing follow; an explicit array replaces them and an explicit `null` resets to all roles.
- Unknown upcoming titles of followed people are imported automatically, at most 5 per person per run.
- A title is notified only when the active policy marks it eligible in the `catalog` or the `upcoming` context, the two contexts whose titles the site shows; an unreleased title has no ratings yet, so it is usually ineligible in `catalog` (`MISSING_GLOBAL_SIGNALS`) and passes through `upcoming`. The feed shows a title unless it is ineligible in `catalog` and not eligible in `upcoming`. `nextToWatch` keeps the `catalog` rule only, since it suggests titles to watch now.
- Adult people (`is_adult`) are not served: 404 `PERSON_NOT_FOUND` on both public endpoints.
- v2 `released` is not sent when the user already has a release subscription on that title.
- Person search and import are v2; until then people enter only through titles we hold.
- Filmographies are stored for viewed and followed people; rows of people nobody follows and nobody viewed for 45 days are evicted. Watch the table size.
- Auto-adding new titles to "Want to watch" is not in v1.
- Notifications are in-app only, one per title, no digest.
- Only events from the last 30 days notify; older unclaimed events are claimed silently and stay in the event feed.
- An hourly sweep (`sweep-person-work`, minute 17) notifies titles with unclaimed events from the last 30 days that would actually notify someone (ready, not deleted, eligible in `catalog` or `upcoming` under the active policy, with a follower who followed before the event and wants that role), newest first, so a freshly imported title is notified once its catalog evaluation lands. Titles without such a follower stay unclaimed until they leave the window. The partial index `person_work_events_unclaimed_idx` serves it.

## Data model

All tables are new except two small changes to `user_notifications`.

`people`

- `id uuid pk`, `tmdb_id int not null unique`, `imdb_id text`
- `name text not null`, `also_known_as text[]`, `profile_path text`, `known_for_department text`
- `biography text`, `biography_language text`, `biography_source text` (`tmdb` or `wikipedia`, null without a bio), `biography_source_url text` (the ukwiki article, only for `wikipedia`), `birthday date`, `deathday date`, `place_of_birth text`, `gender smallint`, `popularity double precision`, `is_adult boolean not null default false`, `external_ids jsonb`
- Sync state: `details_synced_at`, `credits_synced_at`, `baseline_at`, `tmdb_gone_at` (a TMDB 404 is a result, not an error), `sync_fail_count int not null default 0`, `sync_retry_at`, `sync_version smallint not null default 0`
- `created_at`, `updated_at`
- No stored slug; it is derived from `name` with `generatePersonSlug` (`common/utils/slug.util.ts`), the same everywhere a person is linked; a name with nothing left after transliteration gives `person`.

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
- **Ukrainian bio from Wikipedia.** TMDB rarely has a Ukrainian bio. When it has none and the person is not adult, the sync (`PersonBiographyService`) takes `external_ids.wikidata_id`, asks Wikidata for the `ukwiki` sitelink (`wbgetentities`) and reads the article intro as plain text from `uk.wikipedia.org/api/rest_v1/page/summary/{title}` (stress marks dropped). It goes through `WIKI_BIOGRAPHY_PORT` (`WikipediaBiographyAdapter`, `ResilientHttpClient` with the generic User-Agent `WIKIMEDIA_USER_AGENT`; background: 2 retries). A first view (interactive mode) has one budget of `PERSON_INTERACTIVE_SYNC_BUDGET_MS` (4 s, the TMDB interactive timeout, so a first view is never slower than TMDB alone and stays under the storefront's 5 s request timeout with room for the writes) from the start of the sync, measured with `CLOCK_PORT`: Wikipedia is asked only when at least `WIKIPEDIA_MIN_TIME_LEFT_MS` (1.5 s) is left after TMDB, each Wikimedia call gets no retry and at most the time left (1.5 s at most). When it is skipped or runs out (`WikiLookupDeadlineError`), the view stores the TMDB bio (a stored Ukrainian bio is kept), logs `people.biography.wikipedia_deferred` at `debug` with the elapsed time, and `PersonEnrichmentService` queues a background `sync-person` (reason `viewed`) that fetches the Ukrainian bio without a deadline. The choice is `choosePersonBiography`: a Ukrainian TMDB bio wins, then the Wikipedia intro (`biography_source = wikipedia` and the article URL), then the TMDB bio in English. No entity, no `ukwiki` sitelink, a 404 summary, a disambiguation page or an empty intro are results (debug log) and give the English bio. A failed request (logged as `warn`, `people.biography.wikipedia_failed`) or a TMDB answer without a Wikidata id keeps a stored Ukrainian bio, else the English one; neither stores absence. Wikipedia text is CC BY-SA, so a client must show it with attribution and a link to `biographySourceUrl`. Only the sync calls Wikipedia: stubs never do, and existing people pick it up at their next sync (daily when followed, 7 days after a view), with no backfill.
- **Interactive mode** (first view of a stub): no retries, about 4 s timeout; on 429 or timeout serve the stub and enqueue `sync-person`. **Background mode** (queue jobs): the existing TMDB retry config.
- **Refresh:** viewed and older than 7 days → serve stale, enqueue a refresh. Followed → daily `sync-followed-people` dispatcher on the ingestion queue, item jobs `sync-person` on `BACKFILL_QUEUE`, jobId `sync-person_{tmdbId}_{reason}_{utcDay}`.
- **Credit diff** in one transaction: insert new, update changed, delete removed. The first full sync marks everything `is_baseline` and sets `baseline_at`.
- A failed enrichment sets `sync_retry_at` with backoff; the dispatcher skips rows whose retry time is in the future and logs one `warn` summary per run.
- Cleanup: weekly, drop `person_credits` of people nobody follows whose `credits_synced_at` is older than 45 days; never touch events.

### How it is built (piece S)

- **Stubs.** `TitleCreditsStubListener` listens to `media.synced` and reads the title's stored `credits` and every person of its full cast and crew in `media_item_credits` (see the catalog README), so ingestion knows nothing about people and every cast row can link to a person page. A stub upsert changes only people never enriched (`details_synced_at` null) and only when the name or photo differs, keeping a stored photo when the title has none. Stubs are upserted in chunks of 500, so a long show (about 1 500 people) is three statements. The one-time backfill `backfill-person-stubs` walks `media_items` by id in batches of 200; the worker queues it on start with the fixed job id `backfill-person-stubs_v1`, 5 minutes delayed (`PERSON_STUB_BACKFILL_START_DELAY_MINUTES`) so the worker of the previous deploy, which does not know the job, has stopped before it runs, and keeps the finished job, so it runs once per `PERSON_STUB_BACKFILL_VERSION`. The job returns its counts; a kept job that completed without them (an old worker skipped it as unknown) or failed is removed and queued again on the next start.
- **Stub growth.** With the full cast and crew, stubs grow with every synced title: ten long titles added about 4 500 people locally, so expect hundreds of thousands of rows, about 200 bytes each. Nothing that scans `people` picks up stubs: the sitemap lists only titles, `sync-followed-people` starts from follows, and `cleanup-person-credits` filters on `credits_synced_at`, which stubs never have; the partial index `people_credits_synced_at_idx` keeps that weekly query off the stub rows. A stub costs one TMDB call when its page is first opened, so the cast and crew pages, which link every person, raise the number of person pages crawlers can reach; stub pages are `noindex` (`isStub`).
- **Sync** (`PersonSyncService`): TMDB → `mergePersonCredits` → `rankKnownFor` → `diffPersonCredits` against the stored rows → `applyDiff` in one transaction, which also sets `credits_synced_at` and, for a baseline, `baseline_at`. Details are upserted with `COALESCE` (empty `also_known_as` and `external_ids` count as missing; the bio language follows the bio). Every saved row carries `sync_version = PERSON_SYNC_VERSION`; nothing reads it yet, so a bump reaches followed people at the next daily sync and viewed people at their next 7-day refresh. `applyDiff` first claims the person with `credits_synced_at` unchanged since the diff was built; if eviction or another sync got there first it rolls back with a conflict and the job retries.
- **Audience numbers in the diff.** `vote_count`, `vote_average` and `popularity` change on almost every TMDB answer, so comparing them exactly would rewrite most rows every day. They count as a change only when they move more than 10 % (`CREDIT_METRIC_CHANGE_TOLERANCE`) or appear for the first time; a missing number from TMDB never replaces a stored one. Any other change writes the whole row with fresh numbers, so stored numbers stay within 10 % of TMDB. `known_for_rank` is still compared exactly, so a shift in the ranking is always written.
- **Failures.** A TMDB error outside a pending backoff increments `sync_fail_count` atomically (so the BullMQ attempts of one job, or a failed view and the job it queued, count once) and sets `sync_retry_at` to now + 1 h × 2^(fails − 1), at most 7 days; stored fields are never touched. A 404 sets `tmdb_gone_at` and keeps the data. A later success resets both.
- **On view** (`PersonEnrichmentService`, `PERSON_ENRICHMENT_PORT`): a stub, or a person whose credits were evicted, is synced in `interactive` mode, one TMDB call per `tmdbId` per process however many requests wait; on any failure the stub is served and `sync-person` is queued. While the person's `sync_retry_at` is in the future (a failed sync is backing off) a view serves the stored data as is: no TMDB call and no new job, so crawlers cannot hammer TMDB for a failing stub; the first view after the retry time syncs again. A person checked 7 or more days ago (or marked gone 7 days ago) is served as is and a refresh is queued.
- **Jobs.** `sync-person` runs on `BACKFILL_QUEUE` with job id `sync-person_{tmdbId}_{reason}_{utcDay}` (`followed`, `viewed` or `scheduled`). `BACKFILL_QUEUE` keeps failed jobs, and BullMQ ignores an `add` whose id is still kept, so the reason keeps a failed view sync from swallowing a follow's first sync or the daily dispatch, and a single `enqueueSync` removes a kept failed job of the same id before adding. `sync-followed-people` (daily 04:30, scheduler time zone) selects followed people not synced today, skipping a future `sync_retry_at` and people marked gone in the last 7 days, never-synced first, at most 10 000 per run, and writes one `warn` when followed people wait for a retry. `cleanup-person-credits` (Sunday 03:00) evicts in batches of 1 000 and also clears `baseline_at`, so the next sync of an evicted person is a new baseline and old credits never look new; `person_work_events` keeps preventing repeat alerts.

### How events are written (piece F1)

- **In the sync.** After a non-baseline diff, `PersonWorkEventService.announcedEventsFor` decides each inserted credit with `isNewWork`, taking the title status from the ready, non-deleted catalog title on `(type, tmdb_id)`. A dated credit is decided at once, in the catalog or not; an undated credit outside the catalog waits for its import. The events go into `applyDiff` and are inserted in the same transaction as the credits (`ON CONFLICT DO NOTHING` on the event key), so a failed or retried sync can neither lose nor repeat them. A baseline sync writes none. Events are a global ledger: they are written for every person, followed or not, so a credit already known before someone follows never alerts later.
- **A new season of a running show.** For TV credits TMDB gives the show's first air date, so joining season 5 of a show from 2015 looks old. A show credit is also new work when the catalog show has an airing still ahead of now: the earliest of `shows.next_air_date`, the first episode and the first season of a regular season (specials excluded), looked up by `findNextAirings`. The event is then dated by that airing (`newWorkReleaseDate`). The role rules stay: the show has aired, so acting still needs at least 2 episodes. A show outside the catalog is imported first (any non-baseline show credit could have a season coming) and decided after the import by the same rule.
- **Domain types.** `NotifiableTitle` (a title with unclaimed events: `catalogPresence` and `lastOccurredAt`), `ImportableCredit` (an open credit with `firstSeenAt` and `catalogPresence`), `TitleCatalogFacts` (catalog statuses and `NextAirings` by title key) live in `domain/entities/person-work-event.ts`; `CATALOG_PRESENCE` is `ready` (ready, not deleted), `unavailable` (row exists but not ready or deleted, never imported again) or `absent` (no row, may be imported).
- **After the commit** (`followUpPerson`, every non-baseline background sync; an on-view interactive sync skips it so a page view never waits on Redis, failures logged as `warn` and retried by the next sync): for each title of this person with an unnotified event from the notify window (`PERSON_WORK_NOTIFY_WINDOW_DAYS`, 30, shared with the notifier through `shared/contracts`) that some follower wants (created before the event, `notify_groups` null or overlapping the event's `credit_groups`), a ready catalog title is handed to `PERSON_WORK_NOTIFIER_PORT`, a title with no `media_items` row is imported. Non-baseline credits of a followed person first seen inside the same window whose `credit_groups` some follow wants (`notify_groups` null or overlapping) that have no event, have no ready catalog title and could still pass `isNewWork` (an undated one is assumed pre-release, a show is assumed to have a season coming) are imported too. A title whose `media_items` row exists but is not ready or is deleted is never imported again, so a title that failed or was removed cannot take the slots every day; a title that never gets a row (TMDB 404) is retried only while its event or credit is inside the 30-day window and, being picked newest first, cannot hold the slots against newer titles. No attempt column is needed for that. At most 5 imports per person per run (`TITLE_IMPORTS_PER_PERSON_RUN`): event titles newest event first, then credits newest first, then the most popular. Everything here is derived from stored state, so nothing is lost when Redis fails after the commit.
- **Import.** `TITLE_IMPORT_PORT` (`BullMqTitleImportAdapter`) adds `sync-movie` / `sync-show` to the ingestion queue with the `oneshot` job id (`movie_550_oneshot`), the same one the list import uses.
- **After a title sync.** `TitleWorkEventsListener` (every role) handles `media.synced`: the non-baseline credits of that title with no `announced` event are the pending candidates; each is decided again with the now known catalog status and next airing and written with `ON CONFLICT DO NOTHING`, so concurrent syncs are harmless. Such a delayed event takes the credit's `first_seen_at` as `occurred_at`, not the time of the title sync: a credit known before someone followed never alerts that follower, and a credit first seen more than 30 days ago is claimed without a notification (so a cast added on TMDB more than 30 days before its season date is announced stays silent). Then, if the title has an unnotified event from the notify window that some follower wants, it asks for a notification.
- **Follower rule kept in two places.** `followerWantsEvent` in `infrastructure/queries/work-event.conditions.ts` mirrors `followerOfEvent` + `followWantsEventGroups` in `user-actions/infrastructure/queries/person-work-follow.conditions.ts` (people cannot import user-actions). Change both together, or people asks for notifications the notifier then drops, or never asks for ones it would send.
- **Notify request.** `BullMqPersonWorkNotifierAdapter` adds `notify-person-work` to `user-notifications` with job id `notify-person-work_{mediaType}_{titleTmdbId}`, payload `{ mediaType, titleTmdbId }`, removed on completion and failure so a later request for the same title is never swallowed by a kept job; its retry settings copy `USER_NOTIFICATIONS_JOB_OPTIONS`, which people cannot import. The processor (piece N) claims the events with `notified_at`; until it does, every person sync and title sync asks again.
- **Feed.** `GET me/people/events` reads at most 2000 events of the user's followed, non-adult people (`occurred_at` after the follow and after `since`, matching the follow's `notify_groups`, title not `ineligible` in `catalog` unless it is `eligible` in `upcoming` under the active policy), newest first; `buildEventFeed` filters the same rules again, groups them per kind and title, takes the newest known poster, date and status of the group, and returns `limit` titles (default 20, at most 50) from `offset` newest first, with `total` and `hasMore` in `meta`. Past 2000 events since the last visit the oldest titles may miss some people and `hasMore` may be false; the cap keeps the request bounded.

## API

Public, cacheable (no user state; `Cache-Control` is sent on 200 responses only):

- `GET people/:tmdbId` → profile (`tmdbId`, `slug` derived from the name, `name`, `profile` image, `biography` + `biographyLanguage` + `biographySource` (`tmdb`, `wikipedia` or null) + `biographySourceUrl` (the ukwiki article for `wikipedia`, else null), `birthday`, `deathday`, `placeOfBirth`, `knownForDepartment`, `isStub`), `comingUp` (≤ 6: credits that pass the upcoming rule, soonest first, undated last), `knownFor` (≤ 12 by `known_for_rank`), `groups [{ group, total, movies, shows, upcoming }]` (only groups that have credits), `defaultGroup` (the `known_for_department` group, else the largest group, else null), the first 24 `credits` of that group newest first, `hasMore`. `isStub` is true while the person details were never synced (`details_synced_at` null, for example when TMDB was down on first view): the page is incomplete, so the storefront should mark it `noindex`, and the response carries `Cache-Control: public, max-age=10` instead of `max-age=60, stale-while-revalidate=300` (the credits endpoint does the same for a stub). Unknown id → 404 `PERSON_NOT_FOUND` without a TMDB call. The stored person is refreshed through `PERSON_ENRICHMENT_PORT` on every view; if the refresh fails the stored data is served.
- `GET people/:tmdbId/credits?group=&type=&decade=&upcoming=&sort=&limit=&offset=` → `{ group, data, meta }` where `meta` is the standard offset meta (`count`, `limit`, `offset`, `hasMore`, no `total`); `group` ∈ acting, directing, writing, creator (default: `defaultGroup`); `type` ∈ movie, show; `decade` is any year in the wanted decade and drops undated credits; `upcoming=true` keeps future-dated and undated non-baseline credits; `sort` ∈ newest (default), oldest, top (titles in the catalog first by their `media_stats.quality_score`, highest first, a title without a score after the scored ones; then titles outside the catalog by TMDB `vote_count`, highest first, unknown last); `limit` ≤ 48 (default 24); `offset` ≤ 5000; undated last in every sort; order always ends with the credit `id`.
- A credit has `mediaType`, `tmdbId`, `title`, `poster`, `releaseDate` (null = TBA), `creditGroups`, `jobs`, `character`, `episodeCount`, `voteCount`, `voteAverage`, `isUpcoming`, `status` and `media: { id, slug, stats: { qualityScore }, externalRatings } | null`. `media` and `status` come from the catalog title joined on `(type, tmdb_id)` and are null when the title is missing, soft-deleted or not ready. `externalRatings` is `{ imdb, rottenTomatoes }` from `media_items.rating_imdb` (0-10) and `rating_rotten_tomatoes` (critics, 0-100); each is null when unknown; a stored 0 (or a negative value) counts as unknown for both, so the page never shows a real 0.

Per user (`JwtAuthGuard`, never cached):

- `PUT me/people/:tmdbId/follow` body `{ notifyGroups? }`, `DELETE me/people/:tmdbId/follow`
- `GET me/people/:tmdbId/follow` → `{ tmdbId, followedAt (ISO string), notifyGroups: CreditGroup[] | null }` (null = all roles) for one followed person, one indexed query; 404 `PERSON_NOT_FOUND` when the user does not follow the person and for an unknown or adult person (the same rule as the list); `Cache-Control: private, no-store`.
- `GET me/people`, `GET me/people/ids`, `GET me/people/:tmdbId/progress`, `GET me/people/upcoming`, `GET me/people/events?since=&limit=&offset=`
- `GET me/notifications` items gain `people[]` (≤ 3, each `{ tmdbId, name, slug, profile, groups }`) and `peopleCount`. `groups` is the credit groups the person has on that title (`person_work_events.credit_groups`) limited to the follow's `notify_groups` (all when null), in the order acting, directing, writing, creator, so the client can write «Нова роль» for `acting` and «Режисура» for `directing`; it can be empty: `person_work_events.credit_groups` is nullable, and an event whose groups the follow does not ask for gives none.
- `me/people/upcoming` items (`UpcomingTitleDto`) carry `media: { id, slug } | null`, the same shape as `me/people/events`, and so does the `nextUpcoming` of a followed person in `GET me/people` (`UpcomingTitleSummaryDto`); the former top-level `slug` is gone, `media.slug` replaces it. `media` is set when the title is a ready, non-deleted catalog title joined on `(type, tmdb_id)`, null otherwise.
- `me/people/events` returns `{ data, meta }` (standard offset meta with `total` of the titles in the window); an item is `{ kind, occurredAt, mediaType, titleTmdbId, title, poster, releaseDate, titleStatus, media: { id, slug } | null, people: [{ tmdbId, name, slug, profile, groups, jobs, character }] }`.

### Per-user reads behind `me/people`

- A follow row is idempotent on `(user_id, person_id)`; repeating `PUT` only changes `notify_groups`, and only when the body carries `notifyGroups` (omitted = keep). A person that never had a full sync (`baseline_at` null) is queued with `enqueueSync(tmdbId, 'followed')`; a queue failure is logged and does not fail the follow.
- Progress is computed in the domain from the person's credits, each joined to a ready, non-deleted `media_items` row and the user's `user_media_state`. `seen` is a completed movie or a completed or caught-up show, `inProgress` is `watching`, `total` counts every stored credit of the role, `inCatalog` only the ones we hold.
- `nextToWatch` is the best-ranked unseen, not dropped, released catalog title of the main role (the known-for department, else the largest role) that the active catalog policy has not marked ineligible (`media_catalog_evaluations`, active `policy_version`, context catalog; a title without an evaluation still counts, like in the event feed): known-for rank, then popularity, then key.
- `upcoming` is every credit that passes the one upcoming rule above, of followed people, filtered by each follow's `notify_groups` in SQL (so unwanted roles never use up the cap), merged per title, dated first, then undated. At most 2000 matching credit rows are read per request.
- The list shows `progress { seen, total, inCatalog }` over all credits of a person, `mainGroup` with `mainGroupProgress { seen, total, inCatalog }` and the person's next upcoming title. `mainGroup` is picked by `mainGroupOf` (the same rule as `nextToWatch` and `GET me/people/:tmdbId/progress`: the known-for department group when the person has credits in it, else the largest group, ties in the order acting, directing, writing, creator); `mainGroupProgress` counts that group the way the progress card does (`seen` = completed movie or completed / caught-up show, `total` = every stored credit of the group, `inCatalog` = titles we hold) and is read for the whole page in one grouped query (`findSummaries`) that also returns the all-credit `progress`, so the two always come from the same snapshot (a credit in several groups is counted once in `progress` and once per group). Both are null for a person without credits.

## Known limitations (v1)

- A TV credit that first appears with fewer than 2 episodes is not new work; if it later grows to a recurring role, the change is an update, not an insert, so it never alerts.
- When TMDB merges duplicate people, the old id returns 404 and is marked gone; its followers stay subscribed to it and get nothing until they follow the new id.
- The first sync after a follow is the baseline, so a credit announced between the follow and that sync (minutes, since the follow queues the sync) never alerts.
- A stub's `is_adult` is unknown until its first successful sync: until then only the name and photo from title credits are served, and it can be followed.
- One person-work notification per user and title: a second followed person joining the same title later is counted in `people`/`peopleCount` but sends no new notification.

## Cloud Ratingo and Self-host Ratingo

Everything works with the TMDB key alone; Wikidata and Ukrainian Wikipedia need no key. The daily job has no `requiredEnv`. A self-host with 20 followed people makes about 20 TMDB calls a day; Cloud with 10k followed people uses about 17 minutes of the TMDB backfill limiter.

## Delivery

Waves, each piece in its own session and branch, merged into `feat/people-354`:

1. F0-DB (migration, schema, trigger split) · F0 skeleton (ports, DTO shells, module) · A (TMDB `getPerson`) · B (domain core) · H (catalog slug and writers)
2. C (read side and public API) · E (follows, progress, upcoming) · S (person sync, stubs, daily job, cleanup)
3. F1 (event writing and auto-import)
4. N (notifications)
5. Integration, contracts, e2e, review
