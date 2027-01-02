# Catalog Module

The **Catalog Module** is Ratingo's primary data access and query layer for streaming media. It powers all public-facing endpoints: trending lists, movie/show details, search, on-demand import, episode calendar, and provider discovery.

## Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Core Concepts](#core-concepts)
- [Module Structure](#module-structure)
- [Data Flows](#data-flows)
- [Public API](#public-api)
- [Endpoints](#endpoints)
- [Testing](#testing)

## Overview

### Responsibilities

- **Trending & Popular Lists** — Movies and shows sorted by engagement metrics (freshness, quality, watchers)
- **Media Details** — Full movie/show information with user-specific enrichment and verdicts
- **Hybrid Search** — Parallel local DB + TMDB search with deduplication
- **On-Demand Import** — Async TMDB import with job tracking (BullMQ)
- **Episode Calendar** — TV show release schedule grouped by day
- **Hero Selection** — Homepage featured media (2-pass strict → fallback)
- **Provider Discovery** — Streaming service listings

### Key Features

- **Enrichment pipeline** — Raw results → user state → card metadata → verdict → response
- **Degraded state detection** — Graceful fallback when policy evaluations are missing
- **Multi-level deduplication** — In-memory locks, deterministic job IDs, unique DB constraints
- **Stats preservation** — Prevents 0 overwrites from API failures (Trakt watchers sync)
- **Cursor pagination** — Memory-efficient iteration for batch sync operations

## Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                       PRESENTATION LAYER                          │
│                                                                    │
│   MoviesController   ShowsController   SearchController            │
│   ProvidersController                                              │
│                                                                    │
│   DTOs (20+)  │  Filters  │  Validators  │  Utils                  │
└──────────────────────────────┬─────────────────────────────────────┘
                               │
┌──────────────────────────────▼─────────────────────────────────────┐
│                       APPLICATION LAYER                             │
│                                                                     │
│   Services:                                                         │
│   • MovieDetailsService       • ShowDetailsService                  │
│   • CatalogSearchService      • CatalogImportService                │
│   • CatalogUserStateEnricher                                        │
│                                                                     │
└──────────────────────────────┬─────────────────────────────────────┘
                               │
┌──────────────────────────────▼─────────────────────────────────────┐
│                         DOMAIN LAYER                                │
│                                                                     │
│   Repositories (interfaces):   Ports:                               │
│   • IMediaRepository (28)      • IImportJobPort                     │
│   • IMovieRepository (9)       • IMediaMetadataPort                 │
│   • IShowRepository (9)        • IUserStateProvider                 │
│   • IGenreRepository (1)                                            │
│   • IProvidersRepository (1)   Types │ Constants │ Errors │ Utils   │
│                                                                     │
└──────────────────────────────┬─────────────────────────────────────┘
                               │
┌──────────────────────────────▼─────────────────────────────────────┐
│                      INFRASTRUCTURE LAYER                           │
│                                                                     │
│   Repositories (Drizzle):      Adapters:                            │
│   • DrizzleMediaRepository     • BullMQImportJobAdapter             │
│   • DrizzleMovieRepository     • TmdbMetadataAdapter                │
│   • DrizzleShowRepository      • UserStateAdapter                   │
│   • DrizzleGenreRepository     • HeroRepositoryAdapter              │
│   • ProvidersRepository                                             │
│                                                                     │
│   Query Objects (13):          Shared Builders (7) + Mappers (10)   │
│                                                                     │
└────────────────────────────────────────────────────────────────────┘
```

## Core Concepts

### Enrichment Pipeline

Every list and detail endpoint follows the same pipeline:

```
DB Query → User State Enrichment → Card Metadata → Verdict → Response
```

| Step          | Service                  | What it does                                             |
| ------------- | ------------------------ | -------------------------------------------------------- |
| 1. Query      | Repository               | Fetch raw data with joins, filters, pagination           |
| 2. User State | CatalogUserStateEnricher | Batch-fetch user ratings/watchlist (no N+1)              |
| 3. Cards      | CardEnrichmentService    | Add badges (trending, new, hit), continue points         |
| 4. Verdict    | VerdictEngine            | Quality/rating/popularity recommendations (details only) |

### Query Object Pattern

Complex SQL is encapsulated in single-purpose query classes. Each query owns its SELECT fields, WHERE conditions, and result mapping:

```
TrendingMoviesQuery
├── MovieSelectFields        (SELECT clause)
├── TrendingConditionsBuilder (WHERE clause)
├── SortOrderBuilder         (ORDER BY clause)
├── MovieResultMapper        (Row → Domain type)
└── GenreQuery               (Batch genre fetch)
```

Shared builders are composed across queries — `TrendingConditionsBuilder` is reused by movies and shows, `SortOrderBuilder` by all list endpoints.

### Degraded State

When catalog-policy evaluations are missing (e.g. during re-evaluation), queries detect this and return a degraded response:

```typescript
TrendingQueryMeta {
  degraded?: boolean;      // true = evaluations incomplete
  degradedReason?: string; // "No TRENDING evaluations found"
}
```

The UI can display a fallback or loading state instead of empty results.

### Slug Collision Handling

Media slugs must be unique per type. The module handles collisions at multiple levels:

| Level         | Strategy                                                                 |
| ------------- | ------------------------------------------------------------------------ |
| Generation    | `generateSlug(title, tmdbId)` via slugify (Ukrainian locale)             |
| DB Constraint | `UNIQUE(type, slug)` — catches race conditions                           |
| Retry         | On conflict, appends tmdbId suffix: `fight-club` → `fight-club-550`      |
| Fallback      | Empty/null title → `tmdb-{tmdbId}`                                       |
| Length        | Title part capped at 80 chars on a word boundary (Fastify param ≤ 100)   |
| Stability     | A re-sync never changes a stored slug, except a `tmdb-{tmdbId}` fallback |

Old links keep working through `GET /catalog/titles/resolve` (see [Title Resolution](#title-resolution)).

### Our Titles and Descriptions

`MediaUpsertQuery` and `MediaStubUpsertQuery` write through `SOURCE_WRITES_PORT`, which takes our own texts off before the write and puts them back after it (see the fixes README). A stub without a title from TMDB is created as `TMDB #{tmdbId}`; this placeholder never replaces the title of a stored row.

### Fewer Episodes Than Stored

A full list of a season replaces the stored one: episodes that are not in it and that nobody has watched are deleted. The schedule relies on it to clean up after the sources. A moderator who asks for fresh data expects the page to gain, so that sync passes `keepsEpisodesAiredBy` to `IMediaRepository.upsert`.

`losesAiredEpisodes` then compares the stored aired episodes with the new list. An episode is lost when its season is replaced and the list has neither its number nor a move for it (`renumberedEpisodes`). When more are lost than new aired ones came, nothing is deleted: the listed episodes are still updated, the season and episode totals don't go down, and `SOURCE_WRITES_PORT` hears that no season is complete, so our texts stay on the kept episodes. The log line is `catalog.media_upsert.unlisted_episodes_kept`. The next scheduled sync of the show works as usual.

### Stats Preservation

External APIs sometimes return 0 for watchers during outages. The module detects this and preserves the existing DB value:

```typescript
preserveTotalWatchers(value); // 0 → keeps existing, >0 → updates
```

### Stills

Shown as «Кадри» on the title page. TMDB mixes scenes and promo art in the backdrops of a title and marks neither, so a show and a movie get their stills from different places:

- **A show** gets the still of every aired regular episode, one per episode, in episode order (`toShowStills`, ingestion module). Backdrops of a show are never used. Specials and unaired episodes are left out, a picture that several episodes share is kept once, and a show with more than `MAX_SHOW_STILLS` (240) keeps an even spread from the first episode to the last. TMDB gives no sizes here, so `width` and `height` are null. `episode` is the number in our episode list, found through the TMDB pairs of the show. It is null when our list does not have that episode, and the page then shows no number.
- **A movie** gets the backdrops without a language, at least 1280 wide, by votes, at most `MAX_TITLE_STILLS` (100) (`toTitleStills`, tmdb module), with `episode` null, minus the promo art that `MovieStillsService` (ingestion module) finds among them. No free source marks the scenes of a movie, but promo art is nearly always on TMDB a second time, with the title on it. So a backdrop that is also on a backdrop with a language, or on a poster, is promo art, and so is a near copy of such a backdrop. Of several near copies of a scene only the first stays. Promo art that TMDB has only without a title stays, and a scene that is also on a poster is lost; moderators hide the rest. The backdrops that the page already shows (`backdrop_path`, `mobile_backdrop_path`) are left out at read time.

**Comparing pictures.** `picture-match.ts` (ingestion `domain`) works on small gray copies, 160×90 for a backdrop (`w300`) and 120×180 for a poster (`w185`), which `TmdbPictureReaderAdapter` downloads and shrinks with sharp. Both pictures are resized to several scales and lose their smooth shades, so skies and gradients don't look alike. Four patches of the backdrop are looked up in the other picture, and where one fits, 24 tiles of the backdrop are compared at that place. Five equal tiles mean promo art, eight mean a copy (`movie-stills.ts`). On the two movies where every pair was checked by eye, pictures with nothing in common shared at most four tiles. One movie costs one TMDB request, up to 240 thumbnails of `image.tmdb.org` and up to about eight seconds of CPU for the titles with the most pictures; the service gives way to other work after every picture.

**Storage.** One `entity_docs` document per title (`movie_stills` or `show_stills`, body `CheckedStill[]`), because nothing joins them. Every picture that was compared is stored, and the left out ones carry `excluded: true`, so a sync can tell a new picture from a known one; every read drops them (`withoutExcluded`). `TITLE_STILLS_SCHEMA_VERSION` is kept per type: version 1 held backdrops for shows too, and movies are at version 3 since their promo art is left out. Lists of an older version are not shown. Two columns of `media_items` are ours: `stills_checked_at` (when TMDB was last asked, also when it had none) and `hidden_stills` (paths a moderator hid). Hidden stills are left out at read time, so a sync never brings them back.

**Writes.** A full sync saves the stills last; a failed save is logged and does not fail the sync. A movie brings `images` in the same request as the title, and its pictures are compared again only when TMDB has one that the stored list does not. A show reuses the seasons and the pairs that the episode merge has just made, or asks for the seasons itself when there was no merge. When any season or picture did not load, nothing is written and the old list stays; a picture that TMDB answers with 404 is left out. Where sharp does not load, movies keep the list they have (`ingestion.picture_reader.unavailable` in the log). Everything else comes from `backfill-title-stills-dispatcher` (02:45 every night): up to `TITLE_STILLS_RUN_CAP` (5 000) ready titles never checked, or checked over 180 days ago (TMDB allows a cache of six months), trending first, then popular. The cap is low because of the thumbnails of movies: about 39 000 titles take eight nights. A show costs two or more TMDB requests, by its number of seasons. Each becomes a `backfill-title-stills-item` on the `backfill` queue with a priority, so watch history imports, which have none, always go first.

**Reads.** Title details carry `stills`: the total and the first 12, or null. `GET catalog/movies/:slug/stills` and `GET catalog/shows/:slug/stills` return all of them. When a checked title has no readable document (evicted, or an old `schema_version`), the read answers with no stills and clears `stills_checked_at`, so the next night fetches them again.

### Tagline, Age Rating and Year-only Dates

`media_items.tagline` holds only a Ukrainian tagline (`pickUkrainianText`); a Russian or untranslated one is stored as null. `age_rating` is the Ukrainian rating on the scale `AGE_RATINGS`, taken from the UA certification of TMDB (`toAgeRating`, where the state indexes «ДА» and «ЗА» become `0+`); `us_certification` is the US one, shown when there is no Ukrainian. `release_date_year_only` says that only the year of the release date is known. `mobile_backdrop_path` is a backdrop for phones; null means phones show `backdrop_path`.

### Full Cast and Crew

`media_item_credits` keeps the whole TMDB cast and crew of a title, one row per TMDB credit. `media_items.credits` keeps its short shape (ten actors, directors, writers, creators) for the title page and the other readers.

| Column                                  | Meaning                                                                                                |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `media_item_id`                         | The title, `ON DELETE CASCADE`                                                                         |
| `kind`                                  | `cast` or `crew` (`MEDIA_CREDIT_KIND`)                                                                 |
| `position`                              | Order in the TMDB answer: cast sorted by billing order, crew as TMDB lists it with show creators first |
| `person_tmdb_id`                        | TMDB person id; the `people` row is joined on it                                                       |
| `name`, `original_name`, `profile_path` | As TMDB gave them with the title; served only when `people` has no row                                 |
| `characters`                            | Cast only: the character, or for a show every role, most episodes first                                |
| `billing_order`                         | Cast only: TMDB `order`                                                                                |
| `episode_count`                         | Shows only: `total_episode_count` of a cast member, `episode_count` of a crew job                      |
| `department`, `job`                     | Crew only, TMDB English text; codes are derived when read                                              |

Primary key `(media_item_id, kind, position)`, which also serves every read. A movie gives one cast row per character entry and one crew row per job; a show gives one cast row per person (aggregate credits) and one crew row per person and job, plus a `Creator` row (department `Writing`) for each `created_by`.

**Writes.** `MediaUpsertQuery` calls `IMediaCreditsRepository.replace` in the same transaction as the title upsert. Each kind is replaced on its own: a kind TMDB did not return, or returned empty, is `null` in `NormalizedMedia.fullCredits` and its stored rows stay (a partial answer never wipes credits); a kind equal to the stored rows is not written, so a re-sync of an unchanged title writes nothing. The `media_items` row lock of the upsert serializes two syncs of one title.

**Limit.** `replace` stores at most `STORED_CAST_LIMIT` (300) cast and `STORED_CREW_LIMIT` (600) crew credits per title (`limitStoredCredits`, `domain/utils`, property-tested), so the sync and the credits refresh store the same thing. Over the limit it keeps the cast members with the most episodes, then by billing order, and the crew credits of the key jobs first (`KEY_CREW_JOB_CODES`, creator first, then the producers), then those with the most episodes, so no title loses its creators, directors or writers; what is kept stays in TMDB order. A sample of 114 catalog shows on TMDB: 8% of shows pass 300 cast (most with more than 250 episodes), where one-episode guests make 65 to 87% of the cast; the limit cuts 39% of show rows. Law & Order: Special Victims Unit keeps 300 of 7 679 cast (everyone with five or more episodes and some with four) and its cast response drops from 1.4 MB to about 55 KB; Tatort keeps 600 of 2 640 crew credits. `castCount` counts the stored cast.

**Credits-only refresh.** A title that has no rows yet gets them from the `refresh-title-credits` job on the `title-credits` queue (worker in ingestion, `TitleCreditsRefreshPipeline`), never from a full `sync-movie`/`sync-show`, so the ratings providers are not touched. The job asks catalog for the title through `ITitleCreditsRefreshStore` (`findRefreshTarget`: ready, not deleted, rows or not, on the same ready-title condition as `findBySlug`) and stops without a TMDB call when the title is gone or already has rows. Otherwise it makes one TMDB call (`TITLE_CREDITS_SOURCE_PORT`, `TmdbFullCreditsFetcher.getFullCredits`: `/movie/{id}?append_to_response=credits`, or `/tv/{id}?append_to_response=aggregate_credits`, whose body also has `created_by`), builds `FullCredits` with the same `extractFullCredits` as the sync, and writes it with `IMediaCreditsRepository.store`: its own transaction that locks the `media_items` row (`FOR UPDATE`, like the upsert) and calls `replace`. It then emits `title.credits.refreshed` (`TitleCreditsRefreshedEvent`), which upserts the people stubs. The job returns its outcome (`stored`, `already_stored`, `title_gone`, `not_on_tmdb`, `no_credits`) and the cast and crew row counts. A 404 or a title without credits stores nothing. A TMDB or database failure fails the job: three attempts with backoff, `warn` per retried attempt and `error` on the last, with the reason. The worker runs two jobs at once under a limiter of 120 jobs a minute (`WORKER_CONFIG.titleCredits`), so the queue never asks TMDB for more than two titles a second whatever lands in it, and the scheduled syncs on the other queues keep their limits.

**Nightly sweep.** The scheduled `backfill-title-credits-dispatcher` (`scheduled-title-credits`, 01:30 every day in `SCHEDULER_TIMEZONE`, ingestion queue) lists up to `TMDB_BACKFILL_RUN_CAP` (20 000) ready, non-deleted titles without rows (`findTitlesWithoutCredits`), TMDB trending rank first, then by popularity, then by id, and queues one refresh per title (`refresh-title-credits_{mediaItemId}_{yyyymmdd}`) in `addBulk` chunks of 500. It returns `{ titlesQueued, pendingRefreshes }`; while refreshes from an earlier night are still waiting or running, it queues nothing that night (`ingestion.title_credits_backfill.skipped`), so a stalled worker never stacks duplicate jobs. The database is the only record of what is left: a Redis flush loses at most the waiting jobs, which the next night queues again, and a fresh install, whose catalog comes from full syncs, finds almost nothing to do. The first nights after a deploy fill the catalog (about 39 000 titles: 20 000, then the rest, about 2.8 hours each at two a second; a waiting job takes about 1.1 KB of Redis, so about 22 MB per night). After that each night re-checks the titles TMDB has no credits for or no longer has (about 3% of titles and 6% of movies in a sample), about 3 000 calls and 25 minutes a night, and fills any title whose refresh failed or whose credits TMDB added later. The read path never queues anything: a full sync stores the credits of new and scheduled titles, and until a title has rows of a kind, the cast and crew endpoints and `castCount` fall back to the short credits of that kind.

**Size.** About 290 bytes a row with both indexes (measured locally). A sample of 68 catalog titles from TMDB gave a movie 20 rows on average (median 12, p90 39); with the limit a show averages about 125 (114 shows weighted by episode count). For about 39 000 titles expect about 1.4 million rows, about 400 MB.

**Names.** Every person read (the cast and crew pages and the short credits of title details) takes `name` and the photo from the `people` table by TMDB id, so a title page and a person page show the same name; when there is no `people` row, the person's identity across all their live titles is used (the rule and SQL of the people README, **People without a row**), and the TMDB name of this credit only when the identity has none. `originalName` is TMDB `original_name`, for search; it is null in the short-credit fallback. `isStub` is true while the person has no details from TMDB yet (`people.details_synced_at` null, or no `people` row): that page is `noindex` and costs a TMDB call on its first view, so the storefront links it with `rel="nofollow"`.

**Grouping** (pure functions in `domain/utils`, property-tested):

- `groupMovieCast`: one entry per person (roles merged, `character` joined with `/`), sorted by billing order; `main` is the first 10, `other` the rest.
- `groupShowCast`: `main` is everyone in at least half of the show episodes (`shows.total_episodes`, else the largest episode count), by billing order; `recurring` has 5 or more episodes, most first, then billing order; `guest` is the rest in the same order. When nobody is in half of the episodes (an anthology), `main` is the first 8 by billing order and `mainByBilling` is true. A cast with no episode counts at all (the short-credit fallback of a show not synced since) is all `main` by billing order, `mainByBilling` false.
- `groupCrew`: every crew credit lands in exactly one place. `keyPeople` is one entry per person with their key jobs in the order `creator`, `director`, `screenplay`, `writer`, `novel`, `story`, `original_music_composer`, `director_of_photography`, `editor`, `production_design`, `costume_design`, `casting`, people ordered by their first key job, then episodes, then TMDB order. `producers` holds `producer` and `executive_producer` the same way. `otherDepartments` holds every other job by department (`directing`, `writing`, `production`, `camera`, `editing`, `art`, `costume_and_make_up`, `sound`, `visual_effects`, `lighting`, `crew`, then any other alphabetically), one entry per person with their jobs, most episodes first.
- Jobs and departments are codes, the TMDB text in snake case (`creditCodeOf`: `Director of Photography` → `director_of_photography`, `Costume & Make-Up` → `costume_and_make_up`), so the storefront translates them without gendered English.

## Module Structure

```
catalog/
├── presentation/                # HTTP layer
│   ├── controllers/             # 4 controllers (movies, shows, search, providers)
│   ├── dtos/                    # 20+ DTOs with @ApiProperty decorators
│   ├── filters/                 # CatalogDomainExceptionFilter (→ 404/500)
│   ├── mappers/                 # SearchMapper (domain → DTO)
│   ├── utils/                   # pagination, query normalization, calendar grouping
│   └── validators/              # @IsYearRange custom validator
│
├── application/                 # Business logic orchestration
│   ├── services/                # import, search, title resolution, stuck import sweep, details, …
│   └── stuck-imports.scheduler.ts  # worker-only: registers the 15-min recover-stuck-imports job
│
├── domain/                      # Pure business logic (zero Nest/Drizzle deps)
│   ├── constants/               # Thresholds, weights, sort/filter enums
│   ├── errors/                  # MovieNotFoundError, ShowNotFoundError
│   ├── ports/                   # IImportJobPort, IMediaMetadataPort, IUserStateProvider, IStuckImportsSweep
│   ├── repositories/            # 5 repository interfaces
│   ├── types/                   # Query, enrichment, import, search, details types
│   └── utils/                   # Slug generation, legacy slug parsing, release status computation
│
├── infrastructure/              # External integrations
│   ├── adapters/                # BullMQ, TMDB, UserState, Hero bridges
│   ├── mappers/                 # Persistence mappers (domain ↔ Drizzle)
│   ├── queries/                 # 13 query objects + 17 shared builders/mappers
│   ├── repositories/            # 5 Drizzle ORM implementations
│   └── utils/                   # Transaction helper, persistence utils
│
├── public/                      # Module boundary — exports for other modules
│   └── index.ts
│
└── catalog.module.ts            # NestJS module (4 controllers, 5 services, 17+ providers)
```

## Data Flows

### Trending Movies

```
GET /catalog/movies/trending?limit=20&genres=28

1. CatalogMoviesController
   → normalizeListQuery() + applyPaginationDefaults()

2. IMovieRepository.findTrending()
   → TrendingMoviesQuery:
     ├─ JOIN movies + mediaItems + evaluations (ELIGIBLE + TRENDING context)
     ├─ TrendingConditionsBuilder (freshness, quality, genre, year filters)
     ├─ SortOrderBuilder (trending score)
     ├─ GenreQuery.fetchForMediaItems() (parallel)
     ├─ Check: evaluations exist? (degraded state detection)
     └─ MovieResultMapper → TrendingMovieItem[] (isNew, isClassic flags)

3. CatalogUserStateEnricher.enrichItemList()
   → Batch IUserStateProvider.findMany()

4. CardEnrichmentService.enrichCatalogItems()
   → Add badge, trend delta

5. Return { data: [...], meta: { total, limit, offset, hasMore, degraded? } }
```

### On-Demand Import

```
POST /catalog/import/movie/550           (Fight Club)

1. CatalogImportService.importMedia(550, MOVIE)
2. Check in-memory lock (deduplication)
3. Check DB: findByTmdbId(550)
   ├─ If READY → return { status: 'ready', slug }
   ├─ If IMPORTING + job exists → return { status: 'importing', jobId }
   └─ If IMPORTING + no job → re-queue (stuck recovery)

4. Not in DB:
   ├─ IMediaMetadataPort.getMovie(550) → { title: "Fight Club" }
   ├─ generateSlug("Fight Club", 550) → "fight-club"
   ├─ IMediaRepository.upsertStub() → { id, slug }
   └─ IImportJobPort.queueImport(550, MOVIE) → jobId: "SYNC_MOVIE_550"
      (added with `lifo: true` and no `priority`: the `ingestion` worker takes it
       next, while a `priority` would put it behind every non-prioritized batch sync)

5. Return { status: 'importing', id, slug, jobId }

Client polls: GET /catalog/import/status/SYNC_MOVIE_550
→ { status: 'processing' | 'ready' | 'failed', slug?, errorMessage? }
   ('ready' only when the title is READY; a finished job that left it unready reports 'failed')
```

### Stuck Import Recovery

A title stays `importing` forever when its sync job dies mid-run (a worker killed on deploy, a stalled job).
Its detail page answers 404 until someone imports it again, so the worker heals these on its own:

```
StuckImportsScheduler (worker only) → every 15 min → backfill job `recover-stuck-imports`
StuckImportsSweep (STUCK_IMPORTS_SWEEP), up to 100 titles per run:
  IMediaRepository.findStuckImports()            ingestion_status = 'importing', not deleted
  IImportJobPort.getImportJobState(tmdbId, type)
   ├─ active → leave it
   ├─ failed → mark FAILED (a retained failed job means the last attempt failed)
   └─ none   → queueImport() again (deduplicated by job id)
One `catalog.stuck_imports.recovered` warn line when anything was re-queued or failed.
```

### Title Resolution

When a detail page misses, the storefront asks `GET /catalog/titles/resolve?type&slug`
(`TitleResolutionService` over `ITitleLookupRepository`):

1. Exact slug, any ingestion status: READY → `{ status: 'ready', slug }`; otherwise
   `{ status: 'pending', slug, tmdbId, title }` and the page imports the title in place.
2. A fallback slug `tmdb-|show-|movie-{id}` → the title with that TMDB id.
3. A legacy English slug → the most popular READY title whose `title_norm(original_title)`
   equals the slug words (uses the `title_norm` trigram index).
4. Otherwise `MOVIE_NOT_FOUND` / `SHOW_NOT_FOUND` (404).

A `ready` answer with another slug becomes a redirect in the storefront: a real 308 for crawlers
(`proxy.ts`), a redirect in the browser for people.

### Hybrid Search

```
GET /catalog/search?query=matrix

1. CatalogSearchService.search('matrix')
   parseTitleSearchQuery: trims, turns ʼ ’ into ', reads a trailing year ("dune 1984")
2. Parallel:
   ├─ IMediaRepository.search(query, 10)       — MediaSearchQuery, strong matches, fuzzy only if none
   └─ IMediaMetadataPort.searchMulti(text)      — TMDB; a TMDB failure keeps the catalog results
3. TMDB titles not already in the catalog results are classified by ITitleMatchPort
   (TitleMatchQuery: the same SQL as the catalog search, over jsonb_to_recordset)
4. rankTitles(): one list, best relevance first, capped at 20
5. SearchMapper.toResponseDto() → { query, results, local, tmdb }   (local/tmdb are deprecated views of results)
```

Matching and ranking live in `modules/shared/title-search`, shared with the library list searches:

- **Normalization** happens only in Postgres, so a title and a query can never be normalized two different ways. Migration 0055 adds `title_norm(text)` (lower case, accents removed through NFKD, ø ł đ ı ґ ß æ œ folded, apostrophes and the French/Italian elision `l'` `d'` dropped, punctuation turned into spaces) and `title_bare(text)` (the same without a leading article: the, a, an, der, das, le, la, les, el, los, il, lo, gli, het, een; words that are also ordinary words elsewhere, such as die, las, as, o and os, are kept, so «hard» does not match «Die Hard» exactly). Both are built from `lower`, `normalize`, `translate` and regular expressions with explicit character lists, not locale classes, so glibc on Railway and musl in the self-host image give the same result.
- **Indexes**: GIN trigram indexes on `title_norm(title)`, `title_norm(original_title)` and `title_norm(immutable_array_to_string(alternative_titles, ' '))`, and btree `text_pattern_ops` indexes on the first two for queries shorter than three letters.
- **Match tier** of each name, against the query and against the query without its trailing year: exact, prefix, word prefix (in Chinese, Japanese and Thai, which have no spaces, any substring counts as a word prefix), substring, fuzzy (`%`, similarity 0.3). The name with the smallest penalty wins. Queries shorter than three letters match only from the start of a name or word.
- **Relevance** (`relevanceScore`, `TITLE_RANKING_WEIGHTS`): notability `1.5 × log10(votes + 10 × popularity + 1)` minus the penalty of the match: tier (exact 0, prefix 1, word prefix 2, substring 3, found only by TMDB 1.5, fuzzy 5 minus 2 × similarity), plus 0.25 when only the name without its article matched, 0.25 for an exact alternative name (often the only English title of a non-English film) and 1 for a partial one (a working title such as «Brighton Falls» should not lift «Бамблбі» above «Таємниці Ґравіті Фоллс»), 0.5 when the name has more words than the query; the release year typed in the query gives a bonus of 3, a title matched only by the yearless text loses 1; catalog titles get 0.1. An exact name beats a prefix match unless the prefix title is about 30 times better known, so «Шерлок» (series) comes before «Шерлок Голмс», and «The Matrix» before an obscure film called «Matrix». The SQL `ORDER BY` uses the same weights, passed in from the TypeScript constants.
- **Fuzzy matches** are dropped once any strong (exact to substring) match exists, unless the fuzzy title outscores the best strong one («interstelar» still finds «Інтерстеллар» when a little-known film is literally called «Interstelar»). A TMDB title whose names we do not store (TMDB matched it in another language) counts as «found only by TMDB», not as fuzzy.
- **Weak matches far below the best** are dropped too: a title found only by TMDB or only fuzzily stays only if its relevance is within 1.5 of the best result. Famous titles TMDB finds by a name we don't store (Spirited Away, 19k votes) stay; obscure ones it ties to the query through other languages (A Night to Remember for «титаник») go. A TMDB title that only resembles the query counts as found by TMDB, like a catalog title does.
- **Keyboard layout**: a query with Latin letters and no Cyrillic that has no confident match (relevance below 4.5) is searched again as typed on the Ukrainian layout («Rhbr» → «крик»). The retyped results win if their best strong score, minus 1, beats the best typed one; the response then carries `searchedAs` and the dialog says «Показано результати для «…»». Lists in «Моє» apply the same rules through `scopedTitleSearch` in `shared/title-search`: one database probe measures the best strong relevance inside the list, the same `isConfidentScore` and `prefersRetypedScore` decide on retyping, and fuzzy matches keep only rows within 1.5 of the best one (`weakMatchFloor`). The text that won is returned as `effectiveSearch` and drives the list's relevance and order. If the retyped catalog search fails, the typed results are kept and a warning is logged.

The relevance report `npm run search:eval --workspace=api -- --base-url <api>` runs the golden queries in `src/scripts/search-relevance/golden-queries.json` against a running API and prints top-1, top-3, MRR@5, rows above the meant title, misses, unrelated rows in the top five (no query word in any visible name) and latency.

### Movie Details

```
GET /catalog/movies/fight-club   (authenticated user)

1. MovieDetailsService.getBySlug('fight-club', userId)
2. IMovieRepository.findBySlug()
   → MovieDetailsQuery: full data + genres + credits + availability + stats
3. Throw MovieNotFoundError if null → CatalogDomainExceptionFilter → 404
4. CatalogUserStateEnricher.enrichOne() → user rating, watchlist state
5. CardEnrichmentService → badge, continue point
6. computeReleaseStatus() → theatrical / digital / upcoming
7. VerdictEngine → quality, rating, popularity recommendations
8. Return EnrichedMovieDetails
```

## Public API

Other modules should only import from `public/index.ts`:

```typescript
import {
  // Repository tokens
  MEDIA_REPOSITORY,
  MOVIE_REPOSITORY,
  SHOW_REPOSITORY,
  GENRE_REPOSITORY,

  // Types (for scoring, sync)
  type IMediaRepository,
  type IMovieRepository,
  type IShowRepository,
  type MediaScoreDataWithTmdbId,
  type SnapshotCandidate,

  // Stuck import recovery (run by the ingestion BackfillWorker)
  STUCK_IMPORTS_SWEEP,
  type IStuckImportsSweep,
  RECOVER_STUCK_IMPORTS_SCHEDULER_ID,

  // Utilities
  generateSlug,
} from '@modules/catalog/public';
```

### Consumer Modules

| Module           | Uses                                                  |
| ---------------- | ----------------------------------------------------- |
| `ingestion`      | `IMediaRepository` — upsert media, scoring, snapshots |
| `home`           | `HERO_REPOSITORY` — hero block, watching-now          |
| `stats`          | `IMediaRepository` — trending sync, watchers fix      |
| `catalog-policy` | Indirectly via evaluations table                      |

## Endpoints

### Movies

| Method | Path                             | Description                                   |
| ------ | -------------------------------- | --------------------------------------------- |
| `GET`  | `/catalog/movies/trending`       | Trending movies (freshness + quality gate)    |
| `GET`  | `/catalog/movies/popular`        | Popular movies (classics, no freshness gate)  |
| `GET`  | `/catalog/movies/now-playing`    | Currently in theaters                         |
| `GET`  | `/catalog/movies/new-releases`   | Recent theatrical releases (`daysBack` param) |
| `GET`  | `/catalog/movies/new-on-digital` | Recent digital releases (`daysBack` param)    |
| `GET`  | `/catalog/movies/upcoming`       | Upcoming movies, today..today+`days` (120)    |
| `GET`  | `/catalog/movies/:slug`          | Full movie details with verdict               |
| `GET`  | `/catalog/movies/:slug/cast`     | Full cast: `main` (first 10), `other`         |
| `GET`  | `/catalog/movies/:slug/crew`     | Full crew: key people, producers, departments |

### Shows

| Method | Path                                                   | Description                                                                                                                                       |
| ------ | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/catalog/shows/trending`                              | Trending shows                                                                                                                                    |
| `GET`  | `/catalog/shows/popular`                               | Popular shows (classics)                                                                                                                          |
| `GET`  | `/catalog/shows/new-episodes`                          | Shows with recent episodes (`days`, `limit`)                                                                                                      |
| `GET`  | `/catalog/shows/anticipated`                           | Trakt-anticipated premieres ahead, by date                                                                                                        |
| `GET`  | `/catalog/shows/calendar`                              | Episode calendar (`startDate`, `days`)                                                                                                            |
| `GET`  | `/catalog/shows/:slug`                                 | Full show details with seasons                                                                                                                    |
| `GET`  | `/catalog/shows/:slug/seasons/:seasonNumber/overviews` | Episode overviews of one season, each with `isUkrainian`; loaded when a viewer opens an episode, kept out of show details so the page stays small |
| `GET`  | `/catalog/shows/:slug/cast`                            | Full cast: `main`, `recurring`, `guest`, `mainByBilling` for an anthology                                                                         |
| `GET`  | `/catalog/shows/:slug/crew`                            | Full crew: key people, producers, departments, with episode counts per job                                                                        |

The cast and crew endpoints use the slug and 404 rules of title details (ready, not deleted, `MOVIE_NOT_FOUND` / `SHOW_NOT_FOUND`), carry no user state and send `Cache-Control: public, max-age=60, stale-while-revalidate=300` on 200. They return everything in one response, with `castCount` and `crewCount` (distinct people), because the page searches it on the client. A person is `{ tmdbId, slug, name, originalName, profilePath }` (the TMDB path; the client builds the sized URL) plus `character` and `episodeCount` (cast) or `jobs: [{ code, episodeCount }]` (crew); `episodeCount` is null for movies. Title details add `castCount`. Measured on the local catalog (raw / gzip): Friends cast 129 / 40 KB, Game of Thrones cast 113 / 36 KB, Black Mirror crew 161 / 31 KB, Inception crew 129 / 24 KB, Dune cast 8 / 3 KB. The API does not compress; Railway's edge gzips responses on the public domains, while server-side calls over `API_INTERNAL_URL` arrive uncompressed.

### Release calendar

| Method | Path                | Description                                                                           |
| ------ | ------------------- | ------------------------------------------------------------------------------------- |
| `GET`  | `/catalog/calendar` | Episodes and movies by day (`startDate`, `days`, `personalized`, `premieres`, `type`) |

Both episode calendars list shows that are eligible under the active policy in the `catalog` or the `upcoming` context, so a new show stays in the calendar from its premiere until it collects enough votes for `catalog`. `premieres=true` keeps only the first episode of each regular season.

### Sitemap

| Method | Path                      | Description                                         |
| ------ | ------------------------- | --------------------------------------------------- |
| `GET`  | `/catalog/sitemap/movies` | Slugs of released movies worth offering to crawlers |
| `GET`  | `/catalog/sitemap/shows`  | Slugs of shows worth offering to crawlers           |

A ready, not deleted title is listed when at least one of these holds: it has an overview, its title has a Cyrillic letter, `vote_count` is at least `SITEMAP_MIN_VOTE_COUNT` (10), or `release_date` is no older than `SITEMAP_RECENT_RELEASE_DAYS` (90) days. The date rule also keeps announced shows; movies must be released. A title that is left out only disappears from the sitemap: its page stays open and indexable. The rule is checked on a real Postgres in `test/catalog/sitemap-eligibility.db.spec.ts`.

### Search & Import

| Method | Path                            | Description                             |
| ------ | ------------------------------- | --------------------------------------- |
| `GET`  | `/catalog/search`               | Hybrid search (`query` param)           |
| `POST` | `/catalog/import/movie/:tmdbId` | Import movie from TMDB (202 Accepted)   |
| `POST` | `/catalog/import/show/:tmdbId`  | Import show from TMDB (202 Accepted)    |
| `GET`  | `/catalog/import/status/:jobId` | Poll import job status                  |
| `GET`  | `/catalog/titles/resolve`       | Resolve a missing slug (`type`, `slug`) |

### Providers

| Method | Path                 | Description                   |
| ------ | -------------------- | ----------------------------- |
| `GET`  | `/catalog/providers` | Available streaming providers |

### Common Query Parameters

| Param        | Type   | Description                                                                  |
| ------------ | ------ | ---------------------------------------------------------------------------- |
| `limit`      | number | Results per page (default: 20, max: 50)                                      |
| `offset`     | number | Pagination offset                                                            |
| `genres`     | string | Comma-separated genre IDs                                                    |
| `sort`       | enum   | `trending` \| `popularity` \| `ratingo` \| `releaseDate` \| `tmdbPopularity` |
| `order`      | enum   | `asc` \| `desc`                                                              |
| `minRatingo` | number | Minimum Ratingo Score filter                                                 |
| `minQuality` | number | Minimum Quality Score filter (the score behind the card verdict)             |
| `year`       | number | Exact release year                                                           |
| `yearFrom`   | number | Release year range start                                                     |
| `yearTo`     | number | Release year range end                                                       |
| `voteSource` | enum   | `tmdb` \| `trakt` (for `minVotes`)                                           |
| `daysBack`   | number | Time window (new releases/digital only)                                      |

All list endpoints support `OptionalJwtAuthGuard` — authenticated users get enriched responses with personal state (ratings, watchlist).

## Testing

```bash
# Run all catalog tests
npm test -- src/modules/catalog

# Run specific layer
npm test -- src/modules/catalog/domain
npm test -- src/modules/catalog/application
npm test -- src/modules/catalog/infrastructure
npm test -- src/modules/catalog/presentation
```

### Test Coverage

| Layer          | Test Files                                                    | Focus                                    |
| -------------- | ------------------------------------------------------------- | ---------------------------------------- |
| Domain         | `slug.utils.spec.ts`, `catalog-query.constants.spec.ts`       | Pure functions, property-based tests     |
| Application    | `*-service.spec.ts` (5 files)                                 | Service orchestration, edge cases        |
| Infrastructure | `*-repository.spec.ts`, `*-query.spec.ts`, `*-mapper.spec.ts` | SQL correctness, mapping, error handling |
| Presentation   | `*-controller.spec.ts`, `*-filter.spec.ts`, `*-utils.spec.ts` | HTTP integration, validation, pagination |

### Key Test Patterns

- **Property-based tests** — Slug generation edge cases (fast-check)
- **Degraded state tests** — Missing evaluations → graceful fallback
- **Race condition tests** — Concurrent imports, slug collisions
- **Batch operation tests** — Cursor pagination, stats preservation

## Integration Points

### With Other Modules

| Module           | Direction            | Integration                                                 |
| ---------------- | -------------------- | ----------------------------------------------------------- |
| `tmdb`           | catalog → tmdb       | `TmdbMetadataAdapter` wraps `TmdbAdapter` for search/import |
| `ingestion`      | ingestion → catalog  | Uses `IMediaRepository` for upsert, scoring, sync           |
| `home`           | home → catalog       | Uses `HeroRepositoryAdapter` for homepage blocks            |
| `stats`          | stats → catalog      | Uses `IMediaRepository` for trending sync                   |
| `catalog-policy` | catalog ← policy     | Evaluations filter trending/popular queries                 |
| `user-media`     | catalog → user-media | `UserStateAdapter` fetches personal state                   |
| `shared/cards`   | catalog → cards      | Card metadata (badges, continue points)                     |
| `shared/verdict` | catalog → verdict    | Quality/popularity recommendations                          |

## Constraints

- **Domain purity** — Zero Nest/Drizzle imports in `domain/` layer
- **Module boundary** — External access only via `public/index.ts`
- **Pagination cap** — Max 50 items per request (CatalogListQueryDto)
- **Slug uniqueness** — `UNIQUE(type, slug)` constraint with automatic collision handling
- **Evaluation dependency** — Trending/popular queries require catalog-policy evaluations; degraded state returned if missing
- **Idempotent imports** — Duplicate import requests deduplicated at memory, queue, and DB levels
