# Ratingo API — Architecture

> Runtime architecture of the NestJS API (`apps/api/src`).

---

## Tech Stack

| Category      | Technology                         |
| ------------- | ---------------------------------- |
| Framework     | NestJS + Fastify                   |
| Database      | PostgreSQL + Drizzle ORM           |
| Queues        | BullMQ (Redis)                     |
| External APIs | TMDB, Trakt, OMDb, MDBList, TVMaze |
| File Storage  | S3 / Cloudflare R2                 |
| Docs          | Swagger (`/docs`)                  |

---

## Project Structure

```
apps/api/src/
├── main.ts                 # Entry point
├── app.module.ts           # Root module
├── config/                 # Environment configs
│   ├── auth.config.ts      # JWT & bcrypt settings
│   ├── omdb.config.ts      # OMDb API config
│   ├── scheduler.config.ts # Cron scheduler config
│   ├── score.config.ts     # Ratingo Score weights
│   ├── tmdb.config.ts      # TMDB API config
│   └── trakt.config.ts     # Trakt API config
├── database/               # Drizzle schema + migrations
├── common/                 # Shared utilities
│   ├── enums/              # Error codes, media types, statuses
│   ├── exceptions/         # Custom exceptions (App, Database, Validation, NotFound)
│   ├── filters/            # Global exception filter
│   ├── guards/             # ThrottlerRealIpGuard (Cloudflare support)
│   ├── http/               # ResilientHttpClient (retry, circuit breaker)
│   ├── interceptors/       # Response & Performance interceptors
│   ├── interfaces/         # API response interface
│   └── utils/              # Date & media utilities
├── scripts/                # CLI scripts (OpenAPI generation)
└── modules/
    ├── auth/               # Authentication (JWT)
    ├── users/              # User accounts & profiles
    ├── user-media/         # User watch state & ratings
    ├── user-actions/       # Saved items, subscriptions, action log
    ├── catalog/            # Movies/shows catalog
    ├── catalog-policy/     # Catalog eligibility engine
    ├── ingestion/          # Data import from external APIs
    ├── stats/              # Statistics & ratings sync
    ├── insights/           # Trend analytics (risers/fallers)
    ├── job-failures/       # Daily summary of failed BullMQ jobs with a classified reason
    ├── home/               # Homepage (hero block)
    ├── people/             # Person pages and following people
    ├── entity-docs/        # TMDB display data as one document per entity
    ├── reviews/            # Reviews, reply threads, reactions
    ├── fixes/              # Our edits of titles and descriptions over source data
    ├── journal/            # Journal posts and their admin
    ├── provider/           # Where to watch, by region and language
    ├── monitoring/         # Health probes such as the API key check
    ├── tmdb/               # TMDB adapter
    ├── trakt/              # Trakt adapter and its shared rate limiter
    └── shared/             # Shared micro-modules
        ├── cards/          # Card rendering service
        ├── clock/          # CLOCK_PORT
        ├── contracts/      # Types, queue and job names shared by modules
        ├── drop-off-analyzer/  # Show drop-off analysis
        ├── episode-airing/     # When an episode counts as aired
        ├── episode-text/       # Ukrainian text and placeholder rules for episodes
        ├── moderation-roles/   # Whether a person is an admin, a moderator or neither
        ├── score-calculator/   # Ratingo Score calculation
        ├── show-premiere/      # Whether a show has premiered
        ├── title-search/       # Title normalization and matching
        └── verdict/        # Media verdict generation
```

---

## Module Layers

Each module follows Clean Architecture with 4 layers:

```
module/
├── presentation/     # Controllers, DTOs, Swagger decorators
├── application/      # Services (business logic), workers, pipelines
├── domain/           # Interfaces, entities, DI tokens, validation
└── infrastructure/   # Repositories (Drizzle), adapters (HTTP clients)
```

**Rule**: `domain/` has no Nest/Drizzle dependencies — pure interfaces only.

---

## Core Modules

### Auth

- JWT access/refresh tokens with rotation
- Strategies: `JwtStrategy`, `LocalStrategy`
- Guards: `JwtAuthGuard`, `OptionalJwtAuthGuard`
- Token storage in `refresh_tokens` table

### Users

- Profile CRUD with privacy settings
- Public profiles with configurable visibility
- Avatar uploads (S3 presigned URL)
- Settings: `isProfilePublic`, `showWatchHistory`, `showRatings`, `allowFollowers`, `autoSubscribeOnWatch`, `notifyDiscussions` (reply notifications, default on), `notifyReactions` (reaction notifications, default on)
- Short card about a person: `GET /users/:id/card?mediaItemId=` (name, avatar, joined date, tracked shows and movies, progress on the title; counts and progress are null when the watch history is hidden)

### UserMedia

- Watch state: `planned`, `watching`, `completed`, `dropped`
- Ratings (0-100 scale), notes, progress tracking
- Stored in `user_media_state` table
- Viewings with dates (`user_viewings`, `user_viewing_episodes`), see `modules/user-media/README.md`

### UserActions

- **Saved Items**: `for_later`, `considering` lists with reason tracking
- **Subscriptions**: Notifications for `release`, `new_season`, `new_episode`, `on_streaming`, `status_changed`
- **New work by followed people**: the `notify-person-work` job (`USER_NOTIFICATIONS_QUEUE`, payload `{ mediaType, titleTmdbId }`) delivers `person_new_work` notifications with no subscription and the payload `{"workKind":"announced"}`. It runs only for a ready, non-deleted title that is eligible in the `catalog` context of the active policy; otherwise it does nothing and the title's events stay unclaimed for a later job. One statement claims the title's unclaimed `announced` rows of `person_work_events` (`notified_at`) and inserts one notification per follower (followed before `occurred_at`, `notify_groups` null or overlapping the event's `credit_groups`, person not adult) with `ON CONFLICT DO NOTHING`, so a failure rolls the claim back and a retry sends nothing twice. `GET me/notifications` adds `people` (up to 3 followed people with an `announced` event in the title, most popular first; each person has `groups`, the credit groups of the event limited to the roles the follow asks for, in the order acting, directing, writing, creator) and `peopleCount` to these items, read in one query per page
- **Import review**: `import_review` notifications have no title and no subscription (`media_item_id` and `subscription_id` are null; two checks allow that only for this trigger, and `user_subscriptions` refuses the trigger). user-media sends them through `ImportReviewNotifier` from `user-actions/public` with the payload `{ importSource?, missingTitles, showsWithoutProgress }` (no `importSource` when the import mixed sources); nothing is stored when both counts are 0. The dedup index does not cover rows without a title, so user-media claims its batches before it calls the notifier (see the user-media README, «Import review»). `GET me/notifications` returns these items with `mediaSummary: null`; the list and the counts left-join `media_items`
- **Reply notifications**: see «5. Reply notifications» under Runtime Flows
- **Reaction notifications**: see «6. Reaction notifications» under Runtime Flows
- **Web push**: see «7. Web push» under Runtime Flows
- **Action Log**: Event sourcing for all user interactions (`user_media_actions`)

### Catalog

- Public movies/shows catalog
- Trending, now-playing, new releases
- Search (local full-text + TMDB fallback)
- Episode calendar
- Watch providers by region

### CatalogPolicy

- **Policy Engine**: Versioned eligibility rules for catalog filtering
- **Evaluation**: Country/language filtering, breakout rules, relevance scoring
- **Activation Flow**: Prepare → Dry Run → Promote workflow
- **Services**: DiffService, DryRunService, RunAggregationService, RunFinalizeService
- **Background Jobs**: RE_EVALUATE_ALL, EVALUATE_CATALOG_ITEM, WATCHDOG

### Ingestion

- Metadata import from TMDB
- Enrichment: TVMaze (episodes), Trakt/OMDb (ratings)
- Ratings OMDb lacks: OMDb answers `N/A` for the IMDb rating of many titles released since spring 2026 and often omits Rotten Tomatoes, so `BackfillMdblistRatingsPipeline` takes the IMDb rating with its votes and both Rotten Tomatoes scores from MDBList (one request per title, `/tmdb/{movie|show}/{tmdbId}`). Every day it queues released titles that miss any of the three ratings or came out in the last 365 days (`MDBLIST_RATINGS_SETTLE_DAYS`), because a fresh rating keeps moving and a sync without an OMDb value keeps the stored one. `media_items.rt_fetched_at` is the time of the last MDBList answer, whatever ratings it held: the next request comes after 90 days, or after 3 days in the first 30 days after the release. An empty answer stamps it too, a failed request does not. A missing value never erases a stored one; when both sources have a rating, the later write wins. The title's score takes the new rating on its next sync. Up to 900 titles a day are queued, in no order of popularity
- Episode merge (`domain/episode-alignment.ts`, `episode-sync-merge.ts`, `episode-backfill-plan.ts`): TVMaze leads for episodes it knows, TMDB fills per field (Ukrainian title and overview win; still, runtime, rating fill only gaps; a date-only TMDB air date fills an undated episode only two days after it passed). TVMaze and TMDB episodes are paired by one sequence alignment over the whole show, seasons ignored: both lists in (season, number) order, steps 1:1, 1:2 (a TVMaze episode titled `A / B` that TMDB lists as two segments), 2:1 (a TMDB two-parter), an adjacent swap, or a skip on either side. Each step is scored by air date gap (a `YYYY-01-01` date counts as year only), title similarity (character bigrams against the English and the Ukrainian TMDB title; numbered placeholders give no evidence), runtime and same season and number. Shows too long for one pass (over a million cells) are split at anchors: unique exact titles, the same season and number on the same day, or the only episode on a given air day on both sides, which carries daily shows whose TVMaze seasons are years. A pair is kept only at confidence 0.7 or more; a pair with no date or title evidence is kept only between two confident pairs with no skip in between; unpaired episodes with the same unique title are then paired out of order. Pairs live in `episode_tmdb_pairs` (our episode, TMDB episode, segment part, method, confidence) and `show_episode_alignments` holds per show a fingerprint of our list, one per TMDB season, the algorithm version and aired/paired counts. Sync reuses stored pairs while both fingerprints match and otherwise realigns by the fresh TVMaze titles, fetching English TMDB titles only then; a realignment that would change an existing pair keeps those episodes out and queues `align-show-episodes-item`. Details backfill and texts refresh never align: they apply stored pairs and queue that job when the show has no alignment or TMDB changed. The job realigns by TVMaze's own list and titles, rewrites title, overview and TMDB still from the new pairs, and for an episode left unpaired goes back to the TVMaze text only where its Ukrainian text or still belongs to another episode's twin. A show TVMaze cannot find by IMDb id gets an empty marker row unless sync already aligned it. `POST /ingestion/backfill/episode-alignment` queues every TVMaze show with no current alignment. Coverage goes to the `app.episode_alignment.coverage` histogram and to `reporting.episode_alignment_coverage`, from which Veronica's digest notes shows aligned in the last day with fewer than 60% of 5+ aired episodes paired. An undated season takes the date of its first episode. TMDB episodes after the last pair are kept as the season's tail only when that pair has the same season and number on both sides, they air on or after TVMaze's last episode and not within 2 days of any episode of another season, unless the tail is longer than both TVMaze's list and 13 episodes, which means TVMaze lists the show only in part; the season then counts the merged list. A sync prunes stored episodes its source no longer lists only when nobody marked them, dated or not. `BackfillEpisodeDetailsPipeline` applies the same rule to stored episodes every Sunday and skips shows checked in the last 28 days (`shows.episode_details_checked_at`). `RefreshEpisodeTextsPipeline` keeps Ukrainian episode texts fresh between full syncs: every 3 hours (`50 1,4,7,10,13,16,19,22`, clear of trending at :00 and the 08:00/20:00 tracked sync) it reads TMDB's day-granular `/tv/changes`, keeps the shows we store, asks `/tv/{id}/changes` whether any season changed after `shows.episode_texts_synced_at`, and then refreshes the show's episodes from TMDB on the backfill queue (TMDB only, no TVMaze/Trakt/OMDb). A run is skipped while the backfill queue holds 500+ jobs or a tracked-shows batch is still syncing. An episode title counts as Ukrainian when it has a Ukrainian letter and no Russian-only letter and is not a placeholder; overviews need a Ukrainian majority
- TVMaze reliability: `TvMazeAdapter` returns no episodes only for a 404 and throws `EpisodeScheduleUnavailableError` for 429, 5xx, network errors and empty bodies (401/403/429 also emit `external-api.failure` for provider `tvmaze`); it starts at most 18 requests per 10 s. When TVMaze is unavailable the sync drops seasons, `totalEpisodes`, `lastAirDate` and `nextAirDate` from the payload (`domain/stored-episode-schedule.ts`), so stored episodes and show dates stay as they are and no TMDB fallback runs; scoring uses the stored `lastAirDate`
- English titles: `media_items.english_title` holds the English TMDB title (US English first, then any English) for titles whose original has non-Latin letters. A sync asks `/{movie|tv}/{id}/translations` (`EnglishTitleService`, one extra TMDB call) only when the original has a non-Latin letter, differs from the title (trimmed, case ignored, as on the storefront) and no English title is stored, and not again within 30 days of the last check of the same original (`ENGLISH_TITLE_RECHECK_DAYS`, `english_title_checked_at`); it marks a stored title checked after every answer, writes the title only when TMDB has one, so a stored value is never wiped, and marks nothing when TMDB fails. "Non-Latin" is one definition for SQL and code: the character ranges in `common/constants/latin-script.constants.ts` are removed and any alphabetic character left counts (`hasNonLatinLetter` in `database/script-conditions.ts` and `ingestion/domain/title-script.ts`). The storefront shows it under the Ukrainian title only when the reader cannot read the original. `BackfillEnglishTitlesPipeline` is a one-off (`POST /ingestion/backfill/english-titles`): it queues live titles whose `original_title` has non-Latin letters (Cyrillic included) and differs from the title, no English title and no `media_items.english_title_checked_at` on the ingestion queue at low priority; each item reads the translations once and marks the title checked even when TMDB has no English name. Details and local search results return `englishTitle`
- Original episode names: `episodes.original_title` keeps the source name the Ukrainian pick would otherwise overwrite, and `episodes.original_title_language` the language of that value, written together with it. One rule picks the source for both sync and backfill: the TVMaze name wins whenever TVMaze has one for the episode, and the English TMDB name (labelled `en`) only fills episodes without it. A TVMaze name is labelled with the show's original language, except that a name without non-Latin letters on a show in a non-Latin-script language (`NON_LATIN_SCRIPT_LANGUAGES` in `common/constants/latin-script.constants.ts`, the one list on the backend) is labelled `en`, because TVMaze often gives English or romanised names for Japanese, Korean or Russian shows; the same rule runs in `sourceNameLanguage` in code and in SQL (`database/script-conditions.ts`). TVMaze episodes take the TVMaze name in `TvMazeAdapter`; TMDB episodes (TMDB-only seasons and TMDB tails) get the English TMDB name in `EpisodeMergeService`, which first reuses originals stored for the same TMDB episode ids, then the English seasons the alignment already fetched in this sync, and calls TMDB in English only for the remaining aired episodes that are not stored yet or aired in the last 30 days (`ENGLISH_EPISODE_NAME_RETRY_DAYS`), so a season whose English names stay placeholders stops asking. Placeholders (`Episode`, `Episode 1.5`, `TBA`, `To Be Announced`, `Серія N`) are never stored (`pickSourceEpisodeTitle` in `modules/shared/episode-text`). The episode upsert writes `COALESCE(excluded.original_title, episodes.original_title)` and takes the incoming language only with an incoming name, so a sync without a name never erases a stored one; the details, refresh and alignment pipelines do not touch the column. `BackfillEpisodeOriginalTitlesPipeline` is a one-off (`POST /ingestion/backfill/episode-original-titles`): its dispatcher first copies the stored title into `original_title` (with the language from the same rule) for TVMaze episodes of live shows whose title is not Ukrainian and not a placeholder, paging by episode id (no provider call), then queues every show with empty originals and no `shows.episode_original_titles_checked_at` on the ingestion queue at low priority. An item looks the show up on TVMaze by IMDb id (and by a name search whose first air year must be within one year only when some episodes have no TMDB id), takes the TVMaze name by season and number first and the English TMDB name by episode id after it, writes only empty values, and marks the show checked even when nothing matched, so a rerun only picks up shows it has not tried; when TVMaze or a TMDB season fails the item fails and stays unmarked. Show details return `originalTitle` and `originalTitleLanguage` per episode (the stored language, or the show's original language when none was stored)
- Date-only air dates: TMDB episode dates are stored at 12:00 UTC of their calendar day (`middayUtcOfCalendarDate`), which is the same day from UTC-11 to UTC+11, Kyiv included, and marked `episodes.air_date_day_only = true`; a TVMaze airstamp is marked `false` only when the episode has an `airtime`: without one the airstamp is a placeholder (local noon of the service's country, 12:00 UTC for global services) and is marked `true`; legacy rows are `null`. The episode upsert keeps a stored exact instant (`false`) when a day-only TMDB date for the same airing (within 2 days) arrives; a TVMaze date (`replacesStoredAirDate`) always replaces the stored one, so reschedules and old placeholders stored as exact are corrected by the next sync. The calendar returns this as `airDateDayOnly` (legacy `null` reads as `false`), and the storefront then shows only the day
- When an episode counts as aired: an exact date from its instant, a day-only date from midnight in Kyiv of its air day (`modules/shared/episode-airing`; the same rule in SQL is `episodeAiredBy` in `database/episode-airing-conditions.ts`). Marking episodes, progress, up next and caught-up transitions use it, and the API returns the moment as `airedFrom`, so clients only compare it with now. New-episode notifications, premieres, `shows.next_air_date`, the home new-episodes shelf, favourite updates, the hero and the trending and popular lists still use the stored `air_date` itself, so a day-only episode is not announced earlier than before; people who already watched any episode of that release are not notified about it (`findUsersWhoStartedRelease`)
- Release signals (`ReleaseSignalsPipeline`, every 15 minutes, off unless `SCHEDULER_INGESTION_RELEASE_SIGNALS_ENABLED=true`): an experiment that changes no notification. For the first episode of each release of a tracked show within 24 hours of its `air_date` it saves a row in `episode_release_samples` with Trakt's per-episode `watchingNow`, `watchers` and `plays`; an unknown value is `null`, never 0. Episodes with an exact time are sampled too, as the control for choosing the threshold that confirms a day-only release. Storage is bounded: at most 40 rows per run, and each run deletes rows older than 30 days, so the table never holds more than about 115 000 rows (roughly 15 MB); a run also stops after 5 minutes
- Season size: a TVMaze-enriched season stores `seasons.episode_count` from `seasonEpisodeCount` (`ingestion/domain/season-episode-count.ts`): for the latest TVMaze season of a show that is not Ended or Canceled it is the larger of TVMaze's listed episodes and TMDB's `episode_count`, because TVMaze often lists only the first part of a running season; every other season takes TVMaze's list plus any TMDB tail the episode merge kept, so an overcounted TMDB size can still shrink. `shows.total_episodes` is the sum of these season sizes. TMDB's `episode_count` of 0 means unknown and is not written
- Season layout: TVMaze and TMDB often split one show differently (Tokyo Revengers: TMDB has one season of 63 episodes, TVMaze has 24 + 13 + 13 + 13), and mixing the two splits loses episodes, because the sync prunes what the payload does not list. A TVMaze season is contested when TMDB has no season with its number or their first years differ by more than one. Only then does `SeasonLayoutService` align the whole TVMaze list with the whole TMDB list and let `domain/season-layout.ts` choose which seasons come from which source. A contested season belongs to the show when at least half of its episodes pair with TMDB; the others (another show on TMDB, or not announced there) stay out as before. With no such season, the plan is `shared`: TVMaze's agreed seasons, TMDB's for the rest. Otherwise `shared` competes with TVMaze's split if it already holds every episode both sources know, and TVMaze's split competes with TMDB's if it does not. A plan missing over 5% (at least 3) more aired episodes than the best one is out; then wins the plan that moves the fewest watched stored episodes, then the fewest stored episodes, then the one missing fewer, then the first of the two. A stored episode has moved when its season and number are gone from the plan or hold an episode aired more than 2 days apart. So the split a show is stored in is kept between syncs, and a source that lags by a few episodes does not flip it; a TVMaze list that falls far behind does. A row of `episodes` stands for an airing, not for a number, so stored episodes then go to their new numbers with their watch marks and names: `domain/renumbered-episodes.ts` finds a moved episode in the list that has it under the stored number within 2 days, takes its pair, and sends the row to the number of that pair in the plan, also within 2 days. In a daily show 2 days also cover the neighbours, so a row that aired a day or more away from the listed episode stays when another episode of that list aired closer to it, also one across a year boundary: a source inserted or removed an episode since the last sync. A stored season that the plan does not have at all cannot stay, so two rules are wider for it only. A pair whose names match counts even if the sources date it further apart, unless another episode has the same name ("Part 1" and "Part 2" of one story are different names). And when exactly one episode of the whole show is left without a pair on each side and both aired the same day, they are one episode too (the last one of Naruto Shippuden, named differently); with more left, the same day proves nothing: CID and Doraemon have other episodes on it. Inside one season dates alone are not enough, the names must match too: TMDB may date a whole season six days later than TVMaze, and then every episode looks like the previous one. The move travels in the payload (`details.renumberedEpisodes`) and `renumberStoredEpisodes` in catalog applies it before the episodes are written: rows step aside to negative numbers first, so chains and swaps work; a free number takes the row, and where another row already holds the new number, normally the same episode stored twice, the marks are added to it and the old row goes. When both copies are watched, a known date wins over a guessed one, then the earlier over the later. What subscribers were already told about moves too: `last_notified_episode_key` follows its episode, and `last_notified_season_number` follows the last aired episode of that season that the sync moves or keeps, and goes to an earlier season only when no aired episode is left behind, or the next sync would announce an old episode as new, or never announce the next season. When one source has an episode that the other splits in parts, the row goes to the first part and the other parts start unwatched. A move whose row no longer has the expected air date, or whose new number the payload does not list, is skipped, so a second sync planned from the same old state changes nothing. An episode that no source lists under its number at its time stays where it is, watched ones next to the new split. In TVMaze's split `shows.total_seasons` counts the planned seasons, and TMDB season metadata goes only to seasons that start with the same episode on both sides. When every contested season is numbered by year (1900 and up, Naruto), none is chosen and the show is left to TMDB. The lists are compared for them only while a watched episode is still stored under a year that the plan drops, a leftover of imports that kept both splits: its marks go to the TMDB number, and the year season goes. Unwatched ones go without a comparison. When TMDB fails during the choice, the sync keeps the stored episodes, as with an unavailable TVMaze
- Next season: a TVMaze season TMDB does not list is kept when it is the one right after TMDB's last season (in TVMaze's split, after the last planned season), has a dated episode, and TMDB does not mark the show `Ended` or `Canceled` (`domain/next-season-announcement.ts`); it is saved without TMDB season metadata, which the season upsert fills once TMDB lists it
- Ratingo Score calculation
- **Pipelines**: TrendingPipeline, SnapshotsPipeline, TrackedShowsPipeline, NowPlayingPipeline, NewReleasesPipeline, UpcomingMoviesPipeline, AnticipatedShowsPipeline
- BullMQ worker for background jobs

### Stats

- Stats sync from Trakt
- Show drop-off analysis
- Watchers snapshots for trend analysis

### Insights

- Analytics: risers/fallers by period
- Based on `media_watchers_snapshots` time-series data
- Each of the three days compared (today, today − W, today − 2W) reads the snapshot of that day; a title without it is skipped (a missing day is unknown, never 0). A day older than the daily retention below reads the latest snapshot at most `MOVEMENT_SNAPSHOT_MAX_LAG_DAYS` (6) before it instead, which is the weekly point kept for its week (`movementWatchersOf`)
- Snapshot retention (`SnapshotRetentionService`, after a `global` `sync-snapshots` dispatch that went through every candidate): every daily snapshot of the last `WATCHERS_SNAPSHOT_RETENTION.DAILY_RETENTION_DAYS` (181) days is kept, so the 30- and 90-day windows read exactly the days they always read; older snapshots keep only the last date of each ISO week (Monday to Sunday, UTC) per title and region, deleted by id in batches of 5 000. Log `ingestion.snapshots.retention_applied` or `ingestion.snapshots.retention_failed` (the snapshot run still succeeds), counter `app.snapshots.retention` (`outcome`: `deleted`, `failed`). The 365-day window reads the weekly points, up to 6 days before its targets; a title missing the Sunday of such a week is skipped

### EntityDocs

- TMDB display data as one gzip-compressed JSON document per entity in `entity_docs` (ADR-003, `modules/entity-docs/README.md`), behind the `DOCUMENT_STORE` port; Postgres adapter today, S3 later past about 1 GB
- Used by `people` for person pages (biography and the full filmography); rows of `person_credits` stay for followed people
- Not backed up (a restore starts with an empty cache); `RATINGO_PROFILE=selfhost` caps documents at 200 MB with a daily eviction by last view

### Shared Services

- **ScoreCalculator**: Ratingo Score (quality + popularity + freshness). Quality comes from IMDb, Trakt, Metacritic and Rotten Tomatoes; when none of them rated a title, the TMDB rating stands in once it has at least 100 votes. A title with no rating at all gets `qualityScore = null` (no score or verdict on the site) and is ranked as if its quality were neutral
- **DropOffAnalyzer**: Show engagement analysis
- **Verdict**: Media verdict generation for UI
- **Cards**: Card rendering service

---

## Database (Drizzle)

### Core Tables

| Table                    | Purpose                                             |
| ------------------------ | --------------------------------------------------- |
| `media_items`            | Base movie/show info with full-text search          |
| `media_stats`            | Fast-changing stats (watchers, Ratingo Score)       |
| `movies`                 | Movie details (runtime, budget, releases)           |
| `shows`                  | Show details (seasons, episodes, drop-off analysis) |
| `seasons`, `episodes`    | Show structure                                      |
| `genres`, `media_genres` | Genre taxonomy                                      |

### User Tables

| Table                | Purpose                             |
| -------------------- | ----------------------------------- |
| `users`              | User accounts with privacy settings |
| `user_media_state`   | Watch state & ratings               |
| `user_viewings`      | Each viewing of a title, with date  |
| `user_media_actions` | Action event log                    |
| `user_saved_items`   | Saved items projection              |
| `user_subscriptions` | Notification subscriptions          |
| `push_subscriptions` | Devices that receive web push       |
| `refresh_tokens`     | JWT refresh token storage           |

Review tables (`reviews`, `review_replies`, reactions, thread mutes) are described in `modules/reviews/README.md`.

### Catalog Policy Tables

| Table                       | Purpose                               |
| --------------------------- | ------------------------------------- |
| `catalog_policies`          | Versioned policy configurations       |
| `media_catalog_evaluations` | Evaluation results per media item     |
| `catalog_evaluation_runs`   | Run tracking for prepare/promote flow |

### Fixes and Moderation Tables

| Table                | Purpose                                                        |
| -------------------- | -------------------------------------------------------------- |
| `catalog_overrides`  | Our own texts, the only table of these that a sync has to read |
| `catalog_revisions`  | Log of every change of our texts                               |
| `catalog_fixes`      | Fixes proposed or made by people                               |
| `catalog_reports`    | «Something else is wrong» messages                             |
| `moderation_cases`   | Queue of moderators                                            |
| `moderation_appeals` | Disagreements with a decision                                  |
| `moderation_roles`   | Moderators and editors; the admin stays in `users.role`        |

They are described in `modules/fixes/README.md`. Our text lies in the ordinary columns of `media_items` and `episodes`, so every write of titles and overviews from a source goes through `SOURCE_WRITES_PORT` (`modules/shared/contracts`, implemented by the fixes module), which keeps ours in place. Trailers work the same way: `media_items.videos` is what the site shows, `media_items.source_videos` keeps the list of the source from the first edit on and is `NULL` before it. Who may edit is decided by `ModerationRolesPort` (`modules/shared/moderation-roles`): auth uses it for `auth/me`, fixes for its guards.

### Cache Tables

| Table         | Purpose                                                                                |
| ------------- | -------------------------------------------------------------------------------------- |
| `entity_docs` | TMDB display data, one gzip JSON document per `(kind, tmdb_id)`; excluded from backups |

### Analytics Tables

| Table                      | Purpose                                                                         |
| -------------------------- | ------------------------------------------------------------------------------- |
| `media_watchers_snapshots` | Watchers time-series: daily for 181 days, then weekly                           |
| `episode_release_samples`  | Trakt activity around air dates, last 30 days; drop it when the experiment ends |

### Operations Tables

| Table              | Purpose                                                            |
| ------------------ | ------------------------------------------------------------------ |
| `job_failure_days` | Failed BullMQ jobs per Kyiv day, queue, job type, scheduler, class |

`job_failure_days` (module `job-failures`) has one row per Kyiv day, queue, job type, scheduler job id (null for jobs not started by a scheduler; the unique key is `NULLS NOT DISTINCT`) and error class. It holds `failure_count` (every failed attempt), `exhausted_count` (attempts that will not be retried), `first_failed_at`, `last_failed_at` and `last_message` (the newest message, at most 300 characters, with URL query strings, credentials, tokens, long hex keys, mixed-case secrets, e-mails and query parameters removed; UUIDs and ordinary ids are kept).

- **Write path.** `QueueJobMetricsService` (worker processes only, `APP_ROLE` `worker` or `all`) hands every `failed` event to `JobFailureRecorder`. The recorder classifies the error, redacts the message and adds the failure to an in-memory tally per row key, so a storm of failures on one row costs one write. Every 5 seconds, and once more in `onApplicationShutdown` (with a 3-second limit; in the `worker.ts` entrypoint this runs after the BullMQ workers have drained and before the pool closes, while the `main.ts` entrypoint has no shutdown hooks, so with `APP_ROLE=all` the last few seconds can be lost on restart), it writes all pending tallies in one multi-row upsert that adds them in SQL (`failure_count = failure_count + excluded.failure_count`). At most 500 distinct rows wait for one flush; failures for further rows are dropped and counted in a warning. Only one flush runs at a time. `record` never throws, and a failed write is logged with its reason and never reaches the worker.
- **Classes.** `rate_limit`, `access_denied`, `not_found`, `timeout`, `network`, `database`, `other` (`classifyJobFailure`): the error type decides first (database and abort errors), then the upstream HTTP status (`ExternalApiException.upstreamStatus`, `HttpError.status`), then a Node or SQLSTATE error code, and only then the message. Stored as text with a `CHECK` constraint, not a Postgres enum.
- **Retention.** `JOB_FAILURE_RETENTION_DAYS` (14) Kyiv days, today included. After a successful flush, at most once a day per process, the recorder deletes `day < kyiv_today - 13`, which is the same window the view shows; a spec ties the view's `- 13` to the constant. With no failures nothing is written, so the table does not grow.
- **Reporting.** `reporting.daily_job_failures` returns the last 14 Kyiv days to `ai_reader`; Veronica's `job_failures` tool reads it.
- **AI explorer role.** `ai_explorer` (migration `0044`) can read the application tables of `public` except private data: no access to `refresh_tokens`, `oauth_exchange_codes` and `oauth_accounts`, and column grants only on `users`, `user_media_state`, `user_media_actions`, `review_replies`, `review_reports`, `job_failure_days`, `key_health_checks` and `catalog_evaluation_runs`. Default privileges make new tables and views readable at once, so a new table, view or function that exposes personal data must not reach `main` unnoticed: the `migrations` job runs `test/explorer-access`, which fails on a sensitive name, on a free-form column in a table linked to users, on a view without `security_invoker`, on a materialized view, and on a `SECURITY DEFINER` function the role can run; the author either closes the column in a migration or adds a reviewed entry with a reason to `explorer-access.rules.ts`. The role's settings are defaults: a direct session could change the changeable ones with `SET`, but the tool accepts only one `SELECT` or `WITH`, and inside a `SELECT` `set_config` is revoked; `temp_file_limit` is superuser-only and cannot be raised. Migration `0045` takes `pg_terminate_backend`, `pg_cancel_backend`, `pg_logical_emit_message`, `pg_notify`, `set_config`, `ts_stat`, `ts_rewrite`, the `lo_*` writers, the `*_to_xml` functions that run SQL text and the `pg_advisory_*` functions away from `PUBLIC`, sets `temp_file_limit` on the role, closes `import_pending_items` to a column list and sets `security_invoker` on `public_media_items`; the guard also fails when the role can run any of these dangerous functions, when it holds a membership in another role and when a user link reaches a free-form column through any chain of foreign keys (the walk is a recursive `UNION`, so cycles end; `users` itself is not treated as linked, which a self-referencing key on it would otherwise cause). It fails if the migration role may not change those grants (so it needs Postgres 15 or newer and a role with the rights), and the guard does not flag `SECURITY INVOKER` functions, because they run with the caller's rights. Design: `apps/ai/ARCHITECTURE.md` (Database explorer).

---

## Background Jobs (BullMQ)

### Queues

| Queue                  | Purpose                                          |
| ---------------------- | ------------------------------------------------ |
| `ingestion`            | Movie/show import, trending sync                 |
| `backfill`             | Fast TMDB-only fill-ins, watch history imports   |
| `ratings-backfill`     | External ratings under a small daily quota       |
| `title-credits`        | Full cast and crew from TMDB                     |
| `title-refresh`        | One title at a time, when a moderator asks       |
| `stats-queue`          | Stats sync, drop-off analysis                    |
| `catalog-policy-queue` | Policy evaluation, re-evaluation                 |
| `user-notifications`   | Notifications sent to users                      |
| `push-delivery`        | Web push sending                                 |
| `monitoring-queue`     | Health probes such as the API key check          |
| `health`               | Redis probe of the health endpoint, runs no jobs |

### Ingestion Jobs

| Job                                                     | Purpose                                   |
| ------------------------------------------------------- | ----------------------------------------- |
| `SYNC_MOVIE` / `SYNC_SHOW`                              | Single item sync                          |
| `REFRESH_TITLE`                                         | The same sync asked by a moderator        |
| `SYNC_TRENDING_DISPATCHER`                              | Queue trending page jobs                  |
| `SYNC_TRENDING_PAGE`                                    | Sync one page of trending                 |
| `SYNC_TRENDING_STATS`                                   | Sync Trakt stats after trending           |
| `SYNC_NOW_PLAYING`                                      | Now playing movies                        |
| `SYNC_NEW_RELEASES`                                     | New digital releases                      |
| `SYNC_TRACKED_SHOWS`                                    | Dispatcher for tracked shows              |
| `SYNC_TRACKED_SHOW_BATCH`                               | Batch sync with diff detection            |
| `SAMPLE_RELEASE_SIGNALS`                                | Save Trakt activity around air dates      |
| `SYNC_SNAPSHOTS_DISPATCHER`                             | Batch-sync daily snapshots                |
| `CHECK_OVERRIDES_DRIFT`                                 | Nightly: put back our overwritten texts   |
| `CLEAN_UNUSED_IMAGES`                                   | Nightly: delete uploads nobody published  |
| `BACKFILL_EPISODE_ORIGINAL_TITLES_DISPATCHER` / `_ITEM` | One-off: fill `episodes.original_title`   |
| `BACKFILL_ENGLISH_TITLES_DISPATCHER` / `_ITEM`          | One-off: fill `media_items.english_title` |
| `BACKFILL_TITLE_STILLS_DISPATCHER` / `_ITEM`            | Nightly: fetch stills titles lack         |

**First run.** Scheduled jobs only fire on their cron, so a fresh install would wait hours for its first catalog. `FirstRunSeedService` (worker role, `onApplicationBootstrap`) queues one pass when `media_items` is empty, an active catalog policy exists and the scheduler is on: trending (2 pages, no Trakt stats), now playing, new releases, upcoming movies, and the now-playing flags 15 minutes later. It reuses each job's payload from `scheduler.config.ts`, skips jobs turned off there, uses `first-run-<job>` job ids so parallel workers don't double-queue, and logs `catalog.first_run.seeded` or the reason it skipped. Once the catalog has a title it never runs again.

### Stats Jobs

| Job                | Purpose                |
| ------------------ | ---------------------- |
| `SYNC_TRENDING`    | Stats update           |
| `ANALYZE_DROP_OFF` | Show drop-off analysis |

### Catalog Policy Jobs

| Job                     | Purpose                    |
| ----------------------- | -------------------------- |
| `RE_EVALUATE_ALL`       | Re-evaluate entire catalog |
| `EVALUATE_CATALOG_ITEM` | Evaluate single item       |
| `WATCHDOG`              | Monitor stuck runs         |

---

## External Integrations

| Service     | Data                                         |
| ----------- | -------------------------------------------- |
| **TMDB**    | Metadata, posters, trailers, watch providers |
| **Trakt**   | Ratings, watchers, trending lists            |
| **OMDb**    | IMDb/Rotten Tomatoes/Metacritic ratings      |
| **MDBList** | IMDb and Rotten Tomatoes ratings OMDb lacks  |
| **TVMaze**  | Show episode schedule                        |

### Adapters

```
infrastructure/adapters/
├── mdblist/        # MdblistAdapter
├── omdb/           # OmdbAdapter
├── trakt/          # TraktRatingsAdapter, TraktListsAdapter
└── tvmaze/         # TvMazeAdapter
```

---

## Runtime Flows

### 1. Movie/Show Import

```
POST /ingestion/sync { tmdbId, type }
         │
         ▼
    ┌─────────────┐
    │ BullMQ Job  │
    └─────────────┘
         │
         ▼
    ┌─────────────┐
    │ SyncWorker  │
    └─────────────┘
         │
         ▼
    ┌──────────────────┐
    │ SyncMediaService │
    └──────────────────┘
         │
         ├──► DB: status = IMPORTING
         │
         ├──► TMDB: fetch metadata
         │
         ├──► [if show] TVMaze: episodes (unavailable → keep stored episodes, skip TMDB episodes)
         │
         ├──► [if show] TMDB: episodes TVMaze lacks, fields TVMaze lacks
         │
         ├──► Trakt + OMDb: ratings (parallel)
         │
         ├──► ScoreCalculator: calculate Ratingo Score
         │
         ├──► CatalogEvaluationService: evaluate eligibility
         │
         ├──► DB: upsert NormalizedMedia
         │
         └──► DB: status = READY
```

### 2. Trending Sync (Pipeline)

```
POST /ingestion/trending
         │
         ▼
    ┌───────────────────────┐
    │ SYNC_TRENDING_DISPATCHER │
    └───────────────────────┘
         │
         ├──► Queue SYNC_TRENDING_PAGE jobs (pages 1-N)
         │
         ▼
    ┌───────────────────┐
    │ SYNC_TRENDING_PAGE │ (parallel)
    └───────────────────┘
         │
         ├──► TMDB: fetch trending page
         │
         ├──► Upsert media items
         │
         └──► On last page: queue SYNC_TRENDING_STATS
                    │
                    ▼
              ┌──────────────────┐
              │ SYNC_TRENDING_STATS │
              └──────────────────┘
                    │
                    └──► Trakt: sync stats for all trending items
```

### 3. Policy Activation Flow

```
POST /catalog-policy/activate { policyId }
         │
         ▼
    ┌─────────────────────┐
    │ PolicyActivationService │
    └─────────────────────┘
         │
         ├──► Create evaluation run (status: running)
         │
         ├──► Queue RE_EVALUATE_ALL job
         │
         ▼
    ┌─────────────────────┐
    │ CatalogPolicyWorker │
    └─────────────────────┘
         │
         ├──► Iterate all READY media items
         │
         ├──► PolicyEngine.evaluate() for each
         │
         ├──► Store evaluations with new policy version
         │
         └──► Run status: prepared
                    │
                    ▼
         GET /catalog-policy/runs/:id/diff
                    │
                    └──► DiffService: compare old vs new evaluations
                              │
                              ▼
                    POST /catalog-policy/runs/:id/promote
                              │
                              └──► Activate policy, update public view
```

### 4. Authentication

```
POST /auth/login { email, password }
         │
         ▼
    ┌─────────────┐
    │ AuthService │
    └─────────────┘
         │
         ├──► UsersService: find user
         │
         ├──► PasswordHasher: verify password
         │
         └──► Return { accessToken, refreshToken }


POST /auth/refresh { refreshToken }
         │
         ▼
    ┌─────────────┐
    │ AuthService │
    └─────────────┘
         │
         ├──► Verify refresh token
         │
         ├──► Revoke old token
         │
         └──► Issue new token pair
```

---

### 5. Reply notifications

```
POST /me/reviews/:id/replies  ->  ReviewRepliesService saves the reply
         |  DISCUSSION_NOTIFIER_PORT (reviews)  ->  notify-review-reply {replyId}
         |  on user-notifications, job id review-reply_<replyId>
         v
UserNotificationsWorker  ->  ReviewReplyNotifier
         |  REVIEW_REPLY_CONTEXT_PORT (user-actions, reads review tables by schema)
         |  reply-recipients.policy: review author + answered author
         |    minus the replier, thread mutes, notify_discussions = false
         v
user_notifications: trigger review_reply, payload {reviewId, replyId},
created_at = reply time, ON CONFLICT DO NOTHING (dedup index)
```

- One row per recipient per reply; the person answered is found by `replyToUsername` in the thread, else the parent reply's author. A deleted reply or review at job time writes nothing.
- Module direction: reviews depends on `shared/contracts` for the job, not on user-actions; user-actions reads review tables through its own adapter (`ReviewReplyContextQuery`), so there is no module cycle.
- The list (`GET me/notifications`, `NotificationsFeedQuery`) collapses all `review_reply` rows of one thread, read or unread, into one item with the latest reply; the item is unread while any of its rows is. Totals and the unread count count these groups. Marking a grouped item read marks the whole unread thread group. Rows whose reply or review was deleted are left out.
- Each item gets `reply` at read time: actor (without an id; a private profile is anonymous, shown as «Анонім»), `reason` (`your_review` or `your_reply`), `othersCount` in the group, and a 140-character `excerpt` that is null when the reply has a spoiler. Nothing but ids is stored, so renames, deletions and privacy changes apply at once.
- Mute: `review_thread_mutes` via `PUT/DELETE /me/reviews/:id/mute`. Global switch: `users.notify_discussions` via the profile; turning it off stops new reply notifications and keeps old ones.
- Backfill after deploy: the `backfill-review-reply-notifications` job (`{sinceDays, unreadDays}`, default 30 and 7) runs the same policy over replies of the last 30 days, with `created_at` = reply time; replies older than 7 days are stored as read. Start it with `node dist/src/scripts/enqueue-review-reply-backfill.js` on the worker. Running it again creates nothing new.

### 6. Reaction notifications

```
PUT /me/reviews/:id/reaction (or a reply's)  ->  ReviewReactionsService saves the reaction
         |  DISCUSSION_NOTIFIER_PORT (reviews)  ->  notify-review-reaction {target, actorId}
         |  on user-notifications, job id review-reaction_<kind>_<targetId>_<actorId>
         v
UserNotificationsWorker  ->  ReviewReactionNotifier
         |  REVIEW_REACTION_CONTEXT_PORT (user-actions, reads review tables by schema)
         |  reaction-recipient.policy: author of the review or reply
         |    unless they reacted, muted the thread or have notify_reactions = false
         v
user_notifications: trigger review_reaction, payload {reviewId, replyId?, actorId},
ON CONFLICT DO NOTHING (dedup index)
```

- The request does not wait for the queue: the reaction is saved and answered even while Redis is down (replies work the same way).
- One stored row per person and review or reply. It is the record of who the author has already heard about, so a changed emoji or a reaction put back later never notifies twice, and people reacting at once need no counter.
- The worker does not check that the reaction is still there. A job that skipped a removed reaction could swallow the next one, because a job with the same id is dropped while the first is active. The list hides people without a live reaction instead.
- `NotificationsFeedQuery` collapses the rows of one review or reply into one item and leaves out people without a live reaction and deleted reviews and replies; the same rule feeds the list, the totals, the bell and the app icon number. Marking the item read marks all its rows.
- An unread item covers only the people who are new since the last read and keeps the time of the first of them, so it does not jump up the list; `latestUnreadAt` still moves for every new person and comes with the list too, so an open center knows it has shown them. A read item covers everyone and takes the time of the newest person. Its id is always the oldest row.
- Each item gets `reaction` at read time: the newest person (without an id; a private profile is anonymous), `othersCount`, up to three most popular reactions of the same people, and the start of the recipient's own reply. `actorId` is removed from the returned payload.
- Reactions are never pushed: `review_reaction` is not in `PUSH_TRIGGERS`. There is no backfill.

### 7. Web push

```
PUT /me/push/device  ->  push_subscriptions (one row per browser)

deliver-push, every minute on push-delivery
         |  findRecipients: people with a device and unread news younger than a day
         v
push-plan.policy: at most one banner about replies and one about releases per person
         |  claim: push_handled_at = now where still unread and unclaimed
         v
WebPushSenderAdapter  ->  FCM, Apple, Mozilla or Windows push service
```

- Push is a shadow of `user_notifications`: it creates nothing of its own, and the notification center works the same without it. Pushed triggers: `review_reply`, `new_season`, `new_episode`, `premiere`, `release`, `on_streaming`. The others, `review_reaction` among them, stay in the center only.
- Switched on by `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` on both the api and the worker. Without them `GET /me/push/config` returns `publicKey: null`, the web app shows nothing about push and the job is not registered. The job does not depend on `SCHEDULER_ENABLED`. A new key pair makes every device subscribe again.
- `push_subscriptions` holds the browser endpoint and its keys, the site origin, time zone and language of the device. It is closed from `ai_explorer`. Endpoints are accepted only from known push services, because the server posts to them. A person keeps the 10 most recently opened devices.
- Timing (`push-plan.policy.ts`): nothing from 23:00 to 8:00 in the time zone of the device opened last; a reply goes at once, or after `PUSH_REPLY_WAIT_MINUTES` on the worker (1 by default) while the site is open, which is known from `active_at`, written by `GET /me/notifications/unread-count`; the next banner of one thread comes an hour later at the earliest; releases wait until 10 minutes pass without news, 45 at most, and merge.
- Delivery is at most once: rows are claimed before sending. 429, 5xx and network errors get two short retries; 404 and 410 delete the device; any other refusal is only logged.
- A device receives only news newer than itself. Unfollowing a title marks its waiting news as handled. When all sessions of a person end (logout, password change, refresh token reuse), auth removes all their devices through `SIGNED_IN_DEVICES_PORT`.
- The message is a Declarative Web Push document (`web_push: 8030`), so Safari can show it without the service worker. A spoiler reply is announced without its text.

## Rate Limiting

Global rate limiting with tiered protection:

| Tier      | Limit                   | Methods                  | Purpose        |
| --------- | ----------------------- | ------------------------ | -------------- |
| `default` | 600 req/min             | GET, HEAD, OPTIONS       | Browsing       |
| `strict`  | 120 req/min             | POST, PUT, PATCH, DELETE | Mutations      |
| `auth`    | Applied via @Throttle() | Auth routes              | Login/register |

Counters are per client IP. A mutation route that sets its own `strict` limit with `@Throttle({ strict: ... })` (removing from the library, changing a title's state, syncing a show) counts against its own counter instead of the shared 120 req/min one, so other mutations cannot use up its quota and it does not use up theirs.

Uses `ThrottlerRealIpGuard` for Cloudflare/proxy support.

---

## API Response Format

**Success:**

```json
{
  "success": true,
  "data": { ... }
}
```

**Error:**

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid input",
    "statusCode": 400,
    "details": { ... }
  }
}
```

---

## Conventions

- **Controllers** — HTTP routing only, delegate logic to services
- **Services** — business logic, orchestration
- **Repositories** — DB access via Drizzle
- **Adapters** — HTTP clients for external APIs
- **Pipelines** — Multi-step background job orchestration
- **Domain** — pure interfaces, no framework dependencies

---

## How to Extend

### Add a New Module

1. Create folder `src/modules/<name>/` with subfolders:
   - `presentation/`, `application/`, `domain/`, `infrastructure/`
2. Define interfaces in `domain/repositories/`
3. Implement repositories in `infrastructure/`
4. Add module to `AppModule`

### Add a New Background Job

1. Add job type to `*.constants.ts`
2. Register queue via `BullModule.registerQueue()`
3. Add producer (controller/service) with `@InjectQueue()`
4. Add handler in worker or create a pipeline class

### System catalogs (Veronica's system card)

Three catalogs describe what the API runs, one line of plain language per entry:

- `telemetry/scheduled-jobs.catalog.ts` — `SCHEDULED_JOBS`: every scheduled job (the ingestion jobs from `scheduler.config.ts`, each with a required `description`, plus the key-health, movie-release-notification and link-pending-imports schedulers); the scheduler metrics take their job names from it
- `telemetry/monitored-queues.catalog.ts` — `MONITORED_QUEUES`: the queues the queue metrics report
- `config/external-providers.catalog.ts` — `EXTERNAL_PROVIDERS`: the external APIs, by their default base URL

`npm run system-card:update` writes them to `apps/ai/veronica/src/modules/chat/domain/constants/system-card.json`; `scripts/system-card/system-card.builder.spec.ts` fails while that file is stale. A new scheduled job, queue or provider gets its catalog entry and a fresh card in the same change.

### Add a New External API

1. Create config in `src/config/`
2. Create adapter in `infrastructure/adapters/`
3. Inject into orchestration service

### Add a New Pipeline

1. Create pipeline class in `application/pipelines/`
2. Define dispatcher job (queues child jobs)
3. Define item/page jobs (process chunks)
4. Register in module providers

---

_Last updated: December 2024_
