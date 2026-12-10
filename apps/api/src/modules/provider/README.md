# Provider module: where to watch by region and language (ADR-002)

> Status: **Proposed, v2.3** · Date: 2026-12-10 · Tracking: #96
>
> Where to watch a title in the viewer's country, and whether it has audio or subtitles in the viewer's language.
>
> - The open core works for any country with a TMDB key alone.
> - Local services are read by **packs**: separate services that send their data to the core through a public ingest API.
> - The Ukrainian pack is private and runs only for Cloud Ratingo (ratingo.top).
>
> History:
>
> | Version | What changed |
> | --- | --- |
> | v2 | Fixed v1 against the code: offers upserted, a state table, the profile stored in the database, content language moved to its own epic. |
> | v2.1 | Scrapers moved out of the open repo into packs. |
> | v2.2 | Fixes from a second review. The ingest API is treated as public. Packs get a full pass lifecycle. ratingo.top keeps today's catalog and indexing. Every first fill is silent. The availability schema is corrected. Steps are split into reviewable pieces. |
> | v2.3 | Scope cut: build the generic core and the ingest API now, nothing per country. See "Scope: now and later". |

---

## Context

- **Traffic.** Google search is the biggest source of new people and of sign-ups (GA, 16.11–9.12). People land on a title page, stay 10–30 seconds and leave. They come with "where can I watch this, in my language", and the page does not answer it.
- **Competitor.** getshows.io leads with Ukrainian audio per service, read by its own scrapers. It runs only in the cloud.
- **Self-host.** The same product runs at home. A viewer in London needs UK services. Today UA, US and Kyiv are hardcoded.

## What exists today

### Offers

- `media_watch_offers` holds the offers, and TMDB is their only source. Every sync deletes them and inserts them again, so ids change each time.
- Of the four write methods in `media-watch-offers.repository.ts`, only `upsertManyByRegions` has a caller. `upsertMany`, `deleteByMediaItemId` and `deleteByMediaItemIdAndRegion` are dead code.
- The unique index includes the expression `COALESCE(variant_id,'standard')`. Drizzle's `onConflictDoUpdate` cannot target an expression index.
- `TmdbMapper.extractProviders` keeps only UA and US. It returns `null` both when the response has no `watch/providers` and when none of our regions is present. The sync turns `null` into `{}` and clears the regions, so a TMDB answer with missing data wipes good offers.
- `provider_mappings.source` already exists and records how a mapping was created (`'manual'` by default). `provider_unmapped` uses `tmdb_provider_id` as its primary key and has no region.

### Who reads offers

- The policy engine reads offers through `getOffersForMediaBatch`, called from `policy-input.repository.ts` and from the dry-run repository. It has no region filter. On Cloud, eligibility therefore counts both UA and US offers. The default policy `0046` uses `requireAnyOfProviders`.
- `watch-offers.query.ts` has no `ORDER BY`. The mapper keeps the first row per `offerType:providerId` and falls back to US with `isFallback`.
- The storefront does not show availability. The legacy web-client does (`providers-list.tsx`, `providers-region-badge.tsx`).
- `providers.query.ts` counts titles per provider across all regions.
- The public catalog repository does not read offers.

### Notifications

- `on_streaming` is live, for movies only. The subscription is created only while the digital release date is in the future (`movie-release-triggers.ts:15`), and it is claimed once from that date.
- `user_subscriptions` has no region or language.

### Storefront

- The API has the global prefix `api`. The storefront rewrites `/api/:path*` to the API, and self-host exposes only port 8080. Every API route is therefore public: through `api.ratingo.top`, through `ratingo.top/api/...`, and through `:8080/api/...` on self-host.
- `ThrottlerRealIpGuard` keys requests by IP. The Fastify body limit is the 1 MB default.
- `packages/api-contract` is generated from OpenAPI only.
- Title pages read cookies, so they are dynamic, and only fetches are cached (600 s). Cloudflare caches the HTML for 5 minutes, except for the `ratingo-locale` and `ratingo_tracking` cookies; that rule lives in the dashboard.
- `robots.ts` and `sitemap.ts` are built at build time. `SERVICE_TIME_ZONE` is a module constant used by about 20 files, including client components and module-level `Intl` formatters.

### Self-host

- The launcher passes only an explicit list of env variables to child processes.
- `ratingo update` keeps only the variables on an allow-list.
- `settings.json` must have its required fields but tolerates extra keys.
- `sameSettings` compares only the fields it knows.
- Self-host has no admin and exports no telemetry.

### Hardcoded Ukrainian behaviour

Ukrainian-specific behaviour (the episode text filter, title readability, the Wikipedia host, the policy seed `0046`) belongs to content language, which is outside this ADR (see "Content language").

## Scope: now and later

Build the generic core now and nothing for specific countries. Other countries come later as packs, and only if Ratingo takes off.

**Now:**
- Instance profile: home region, time zone, indexing.
- Offers upserted per source, language tracks, availability state.
- The ingest API with tokens and pass safety. The private Ukrainian pack uses it, and it stays open for anyone else.
- The watch block, the notifications and the sitemap index.
- Cloud keeps storing UA and US offers, and the catalog counts both, as today.

**Later, only if it takes off:**
- Diaspora countries on Cloud.
- The watch-provider backfill for added regions (2d).
- Auto-registering unknown TMDB providers on self-host.
- The admin page for reviewing matches.
- An open example pack and a pack author guide.

The profile still keeps TMDB data for its own regions (2b). That is generic code with no per-country work, and without it a self-host instance outside Ukraine would have no data for its home country.

## Decision

### 1. Instance profile

**Fields:**

- `homeRegion`.
- `regions`: where-to-watch data is kept for these. The home region is always included.
- `eligibilityRegions`: the regions whose offers count for catalog eligibility.
- `timeZone`.
- `publicIndexing`.

| Field | Cloud | Self-host default |
| --- | --- | --- |
| `homeRegion` | UA | from setup |
| `regions` | UA, US (diaspora later) | `[home]` |
| `eligibilityRegions` | UA, US, as today | `[home]` |
| `timeZone` | Europe/Kyiv | from setup |
| `publicIndexing` | true | false |

- **Source of truth.** One `instance_settings` row in the database.
  - Env (`HOME_REGION`, `EXTRA_REGIONS`, `TIME_ZONE`, `PUBLIC_INDEXING`) seeds the row only when it does not exist. After that the row wins, and env that differs logs a `warn` once.
  - A restored backup brings its own row. That is intended, and it is logged.
  - The launcher never writes the profile into `settings.json`, so an older image can still start.
  - `publicIndexing` is seeded `true` when `APP_ENV=production`, otherwise `false`.
- **Changing it.**
  - Cloud: `PATCH /api/admin/instance` (`AdminJwtGuard`).
  - Self-host: `ratingo profile show|set`, an in-container command that writes the row.
  - Adding regions enqueues the watch-provider backfill for the added regions only (section 2).
  - Values are validated: region codes against ISO 3166-1, time zones against `Intl.supportedValuesOf('timeZone')`.
- **Setup and update.** The self-host setup page asks for country and time zone and passes them as seed env. `buildApiEnvironment` passes the profile variables, and the CLI adds them to `SETTINGS_FROM_SHELL`.
- **API.**
  - The profile is read once per process by a `registerAs('instance')` config backed by the database row, cached and refreshed on change.
  - Domain functions receive the profile as an argument. `TmdbMapper` becomes an injected instance.
  - Fast-check tests run over several profiles.
- **Storefront.**
  - The root layout reads `GET /api/meta/instance` through `cache()` and a 300 s fetch cache, with a short timeout. If that fails, it uses the last good value, then env, then the built-in defaults. It never throws.
  - An `InstanceProfileProvider` gives the profile to client code.
  - `SERVICE_TIME_ZONE` is removed: formatters take the zone as an argument and include it in their cache key. This touches about 20 files and gets its own PR.
  - `robots.ts` and `manifest.ts` are rendered per request. `robots` uses `publicIndexing`, and when the profile cannot be read it falls back to `IS_PRODUCTION_SITE`, never to "off". A test checks that production never serves `Disallow: /` when the API is down.
  - GA and Clarity keep `IS_PRODUCTION_SITE`.
- **Viewer language** for the watch block is `preferred_language`, else the UI locale.

### 2. Regions

- **Missing data is not "no providers".**
  - `extractProviders` returns `undefined` when the response has no `watch/providers`, and `{}` only when TMDB answered without our regions.
  - The adapter's `{}` fallback (`tmdb.adapter.ts:188,243`) becomes `undefined`.
  - The persistence mapper keeps the stored raw value when the new one is `undefined`.
  - This ships first, on its own.
- **More regions.** `extractProviders` keeps every country in `profile.regions`. Mappings are resolved for all regions in one query.
- **Eligibility.**
  - Policy input reads offers of `eligibilityRegions` only. On Cloud that is UA and US, so the catalog stays exactly as it is.
  - Any later change to `eligibilityRegions` first runs the dry-run repository and publishes the titles gained and lost.
- **Unknown providers.** Unmapped tracking covers every region in the profile. Auto-registering them on self-host (`AUTO_REGISTER_TMDB_PROVIDERS`, id `tmdb-<id>`) is **later**. Until then a self-host instance outside UA and US shows only providers already in the registry.
- **Backfill (later).** Not needed while Cloud stays on UA and US and self-host keeps its region from the first sync.
  - A `backfill-watch-providers` job runs on the `backfill` queue. It needs a new `getWatchProviders(type, tmdbId)` adapter method for TMDB's standalone `/watch/providers`.
  - It runs only for added regions and is rate-limited.
  - It takes an advisory lock per title, because a normal sync of the same title can run at the same time.
  - Rows it creates are silent (section 4).
- **The old availability response** (`AvailabilityDto` with `isFallback`) stays unchanged while the web-client uses it. The storefront uses the new watch endpoint (section 7), which has no fallback.
- **User region.** A user's region must be in `profile.regions`. A stored value outside the list reads as the home region, and the settings list comes from the profile.

### 3. Offers: upsert per source

**New columns on `media_watch_offers`:**

| Column | Notes |
| --- | --- |
| `data_source text not null default 'tmdb'` | Metadata-only change. Named `data_source` so it does not clash with `provider_mappings.source`. |
| `external_id text not null default ''` | TMDB uses `''`. A pack uses its item id; a season-level item has its own id, so seasons never overwrite each other. |
| `first_seen_at timestamptz null` | Left null for existing rows ("unknown"), so the migration does not update the whole table. |
| `last_seen_at timestamptz` | Set on every upsert. |

- `tmdb_provider_id` becomes nullable. The domain types and DTOs follow.
- **Unique key:** `(media_item_id, provider_id, COALESCE(variant_id,'standard'), distribution_channel, offer_type, region, data_source, external_id)`.
  - The migration creates the new index before dropping the old one. Building it blocks offer writes briefly; measure on a production-size copy and add a `squawk` exception with the measured time.
  - The migration is one-way once pack rows exist.
- **Writes.**
  - Upsert with raw SQL that targets the index expression (`ON CONFLICT (…, (COALESCE(variant_id,'standard')), …)`). Insert sets `first_seen_at`, and a conflict sets `last_seen_at` and the fields.
  - Then remove the unseen rows of the same scope. For TMDB the scope is `(media, data_source='tmdb', region)`. For packs it is `(data_source, external_id)`.
  - The three dead write methods are deleted. The remaining method takes `dataSource` as a required argument and is tested to leave other sources' rows alone.
- **Tracks:**

```text
watch_offer_tracks
  offer_id            uuid  -> media_watch_offers.id, on delete cascade
  season_number       int   null = whole title
  audio_languages     text[]
  subtitle_languages  text[]
  audio_kind          text  dub | voiceover | original | unknown
  unique nulls not distinct (offer_id, season_number)
```

Season rows override the whole-title row for their season. They are replaced in the same transaction as their offer.

- **Pack provider mapping.** New tables, so the TMDB mapping tables and their admin stay as they are:

```text
provider_source_mappings   (data_source, external_provider_id, region default 'global') -> provider_id
provider_source_unmapped   (data_source, external_provider_id) primary key, last_seen_name, seen_count
```

- **Read model.** One repository with three reads:
  - **Watch block, per title.** Dedupes by `(provider, offer_type, channel)`. Each field comes from the highest-ranked source that has it, and packs outrank TMDB for links and tracks. Among packs the order is `watch_sources.priority`. Rows are ordered by `(provider priority, source rank, id)`.
  - **Provider facets.** An aggregate with a region parameter, home region by default.
  - **Policy input.** Uses `eligibilityRegions`. When a pack offer has no variant and a TMDB offer for the same provider is ads tier, TMDB's tier wins.

  All three hide offers of soft-deleted titles, and pack offers whose `last_seen_at` is older than 14 days.

### 4. Availability and notifications

```text
media_availability
  media_item_id uuid, region text, language text not null default ''   -- '' = any language
  state              pending | available | unavailable
  pending_since, available_since, unavailable_since, last_event_at
  silent             bool
  primary key (media_item_id, region, language)
```

**Writes.** In the offer transaction:

1. `INSERT … ON CONFLICT DO NOTHING` for each affected `(region, language)`.
2. `SELECT … FOR UPDATE` in a fixed order (region, then language).
3. Update the state from the merged read model.

**Transitions:**

- An offer appearing moves the state to `pending`.
- An hourly sweeper moves `pending → available` after 12 hours.
- The same sweeper moves `available → unavailable` after 3 days with no visible offer, including pack offers hidden by the 14-day rule.
- A return within 14 days of `unavailable_since` makes no event.

**Silent fills.** These rows are written with `silent = true` and never emit an event:

- the baseline migration;
- the region backfill;
- a pack source before its first completed full pass (`watch_sources.bootstrapped_at`).

A silent row starts emitting events only after it has reached a settled state. This protects existing subscribers from "now on Netflix" floods for titles that have been there for years.

**Movies: `on_streaming`.**

- Saving a movie creates an `on_streaming` subscription whenever the movie is not yet available in the subscriber's region, not only while a digital date is pending.
- A new claim query fires on whichever comes first: the digital release date, or `available` in the subscription's region. Both share `last_notified_at`, so the notification goes once.

**Subscriptions.** `user_subscriptions` gains nullable `region` and `language`, filled when the subscription is created from the user's preferences or the instance defaults. The unique index stays `(user, media, trigger, channel)`, so each title has one region and language per subscription.

**`language_available`.**

- A new trigger, for movies and shows.
- It fires when `(media, region, language)` becomes available, once per subscription. A dubbed season arriving later does not notify again.
- The enum value is added in its own migration and compared as `trigger::text` in later statements.
- It needs a push and email template and both dictionaries.

**Shows.** A show is available when any season has an offer. `new_season` stays as it is, and shows do not use `on_streaming`.

**Delivery.**

- A state change goes through an event type in `modules/shared/contracts`. It is emitted by `provider` and consumed by `user-actions`, which enqueues `notify-availability` on `user-notifications` (claim, then sweep). This adds no import cycle between modules.
- The same events feed #624.

### 5. Packs: sources outside the open core

The core stays MIT and holds no scraper of a commercial service. Packs are separate services that push data. The Ukrainian pack is private and runs only for ratingo.top.

Packs are separate services rather than packages inside the image:

- the public repo, its CI and the self-host image never contain private code;
- legal exposure stays with whoever runs the pack;
- anyone can write a pack for their country;
- the core worker stays one replica.

#### Public surface

- **Paths.** The ingest API lives at `/api/internal/watch-sources/v1/...` and is reachable from the internet.
- **Cloud.** The storefront proxy and Cloudflare deny `/api/internal/*`, and the Ukrainian pack calls the API over Railway private networking.
- **Self-host.** The API is only reachable through `:8080`, so it is fully hardened:
  - **Tokens.**
    - Format `rws_<prefix>_<secret>`. The database stores the prefix, a SHA-256 hash, `created_at`, `last_used_at` and `revoked_at`.
    - Lookup is by prefix, and the comparison is constant-time.
    - A rotation keeps two tokens valid for an overlap window.
  - **Binding.**
    - The token is bound to one source.
    - The `{id}` in the path must equal the token's source.
    - `data_source` always comes from the token, never from the body.
  - **Rate limits.**
    - A throttler tier keyed by token prefix.
    - A per-IP limit on failed authentications before any lookup.
  - **Payload.**
    - `@RouteConfig({ bodyLimit: 5 MB })`.
    - DTO limits:
      - at most 500 items per batch, 20 offers per item and 10 tracks per offer;
      - bounded string lengths;
      - https links only;
      - `seasonNumber` between 0 and 200.
    - Ingest DTOs use whitelist without `forbidNonWhitelisted`, so a newer pack can send extra fields.
    - Responses keep the `{success, data}` envelope, which is documented.
  - **Regions.** Offers outside the source's `regions` are rejected.
- **Registration.**
  - A source exists only after the owner registers it, and its token is shown once.
  - Cloud: admin endpoints under `AdminJwtGuard`.
  - Self-host: `ratingo source add|list|rotate|revoke`. `list` shows each source's state, because self-host has no telemetry.
  - With no sources registered, the ingest routes return 404.

#### Providers

- A pack declares its services: `externalProviderId`, name and optionally a logo URL.
- The core never creates or changes `provider_registry` rows for a pack.
- A declared service is mapped automatically only when its normalized name exactly matches an existing registry entry. Otherwise it goes to `provider_source_unmapped` for the owner or admin.
- Logo URLs are never fetched. They are shown only in review.
- An offer for an undeclared or unmapped service is dropped and counted. It comes back in the batch result as `rejected[]` with a reason constant and never fails the batch.

#### Pass lifecycle

```text
watch_source_passes         id, source, kind (full | incremental), state (open | completing | finalized | failed | aborted),
                            declared_batches, declared_items, opened_at, last_activity_at
watch_source_pass_batches   (pass_id, seq) unique, item_count, state (queued | applied | failed)
watch_source_pass_items     (pass_id, external_id, season_number) unique nulls not distinct; the latest batch wins
```

- **One open pass** per `(source, kind)`. Opening a new one aborts the old one, and a pass idle for 24 hours is aborted by the sweeper.
- **Batches.**
  - `items` takes `batchSeq`, stores the batch row, and enqueues `apply-watch-source-batch` with jobId `wsb-<passId>-<seq>`.
  - A re-sent batch is a no-op once it has been applied.
- **Completion.**
  - `complete {batchCount, itemCount}` answers `202` and sets `completing`.
  - The pass is finalized only when every declared batch is `applied`.
  - A batch that still fails after its retries fails the pass.
  - `GET passes/{id}` reports the state.
- **Removal** happens only when a `full` pass is finalized:
  - The previous full pass must have at least 50 matched items, and this pass's matched count must be within 30% of it. Otherwise the pass is `suspicious` and nothing is removed.
  - The first full pass removes nothing and sets `bootstrapped_at`.
  - An `incremental` pass removes only the items it lists in `removed[]`.
- **Expiry.** Pack offers not seen for 14 days are hidden, and a purge job deletes them after 60 days.
- **Stale sources.** A source without a finalized full pass in 8 days is flagged.

#### Apply worker

- **Queue.** `watch-sources`, with concurrency 1 and its own limiter in `queue.config.ts`.
- **Chunking.** A job works in chunks of 100 and commits per chunk.
- **Matching** (section 6) skips the fuzzy step when an item already has a link and its title and year are unchanged. Fuzzy matching uses `pg_trgm` (enabled in `0018`) with a trigram index on the title and original title.
- **Side effects.** When a title's offer set changes:
  - a catalog policy evaluation is enqueued through `catalog-policy/public`;
  - the storefront is revalidated through the existing web revalidation client (`config/web-revalidation.config.ts`).
- **Dependencies.** The `watch-sources` module depends on the `public/` barrels of `provider`, `catalog` and `catalog-policy`.

#### Contract and testing

- **Contract.** The ingest DTOs are in Swagger under the tag `watch-source-ingest`, and the version is in the path. Nullable fields have an explicit `type:`.
- **Pack author guide (later).** A section with the endpoints, limits, the pass lifecycle and the reject reasons. The Swagger DTOs are enough for the private pack.
- **Fake pack.** A fake pack in the API e2e tests runs every endpoint end to end. The Ukrainian pack goes to production only after its full lifecycle has passed on dev.

#### The Ukrainian pack

- **Repo and runtime.** Repo `ratingo-watch-ua`, private. It runs as its own Railway service in production and talks to the API over private networking.
- **Scope.** Kyivstar TV, then Sweet.tv, then MEGOGO (availability only).
- **Responsibilities.** It owns crawling, `lastmod`, resuming, politeness, `robots.txt`, sessions, parsing and contract tests.
- **Legal.** Its repo records a reading of each service's terms and `robots.txt` before it ships.

#### Ops checklist for the core

- **Queue registration.**
  - `BullModule.registerQueue`;
  - `APP_QUEUE_NAMES` in `offline-redis.ts`;
  - `monitored-queues.catalog.ts`.
- **System card.** Run `system-card:update`.
- **Jobs.** jobIds contain no `:`. Every queue sets `removeOnComplete` and `removeOnFail`.
- **Metrics.** `watch_source_*` metrics are labelled by source id only, to stay under the 15k-series cap.
- **Alerts.** Grafana rules on the "Ratingo Telegram" receiver fire for:
  - a suspicious pass;
  - a stale source;
  - a failed batch;
  - an unmatched spike.

### 6. Matching

```text
source_title_links
  data_source, external_id, season_number (null = whole title)
  media_item_id     uuid null -> media_items.id on delete set null
  status            matched | unmatched | not_in_catalog
  confidence        real
  method            imdb | tmdb | fuzzy | manual
  candidates        jsonb, at most 5
  locked            bool    automatic matching never changes a locked row
  last_seen_pass_id, last_seen_at
  unique nulls not distinct (data_source, external_id, season_number)
  index (media_item_id)
```

- **Automatic rules,** because self-host has no admin:
  - A match by IMDb or TMDB id is accepted.
  - A fuzzy match is accepted only when type and year are the same, there is one candidate, and the confidence is at least 0.92.
  - An item with an IMDb or TMDB id that Ratingo does not have is `not_in_catalog`.
  - Anything else is `unmatched`.
- **Soft-deleted titles.** Their offers are hidden by the read model and the link stays. Restoring the title brings the offers back.
- **Corrections.** Wrong-audio reports (#41) become `locked` manual links through an admin endpoint on Cloud. The review page for unmatched items is **later**.

### 7. Title page

- **Server render.**
  - The page is rendered for the home region with the viewer language taken from the UI locale. This is what Googlebot sees.
  - No new `cookies()` or `headers()` read is added. A test fails if one appears under `app/(shell)/(details)/**`.
- **Watch API.** A new endpoint, `GET /api/catalog/{type}/{slug}/watch?region=&lang=`.
  - It validates the region against the profile.
  - It returns the read-model groups and no fallback.
  - The server fetch for the home region is keyed by `(type, slug)` only.
- **Other regions.**
  - When the viewer's region is not the home region, the block and the hero line show a fixed-height skeleton until the client has fetched. Home-region data is never shown first.
  - A guest's country is kept in localStorage. On login the user's preference wins and the guest value is cleared.
- **Groups.**
  - In your language: dubbing first, then voice-over.
  - Subtitles only.
  - Other.

  The language groups appear only when the title's original language differs from the viewer's and a source reports tracks. Otherwise the page says "audio language not stated".
- **Hero line.** Under `RatingsPanel`: 2–3 logos and a short summary.
- **Strings.** Both dictionaries get the new strings, plus a translation scope for `/watch`.

### 8. SEO

#### Sitemap index

It ships first and depends on nothing.

- `/sitemap.xml` is a route handler that returns a `<sitemapindex>`.
- Chunks live at `/sitemap/{type}/{page}.xml`, at most 10k URLs each, and revalidate every 1800 s like today.
- The API sitemap endpoints get offset pagination over a stable order `(slug, id)` and a count endpoint.
- A chunk whose fetch fails returns 5xx and logs a `warn`, so the previous cached copy stays.

#### Watch subpages

`/movies/{slug}/watch` and `/shows/{slug}/watch`:

- **Existence** is decided in `generateMetadata` and in the page before any Suspense, with no route-level `loading.tsx`. The skeleton sits inside the page after that check. Verify the 404 with `curl -I`.
- **Own identity.** The page has its own title ("Where to watch {title} in {country}"), a description built from the service names, `Offer` JSON-LD and a self-canonical.
- **Freshness.** Revalidation goes through `revalidatePath(path, 'layout')`.
- **Sitemap.** These pages get their own part from a bulk endpoint with `offersUpdatedAt`.

#### `llms.txt`

- Built from the profile.
- Returns 404 when indexing is off.
- On ratingo.top it ships only after the AI-bot decision in Cloudflare. It is a separate PR.

## Content language (separate epic, #659)

Switching the catalog's own language means:

- **Episode text.** It is filtered to Ukrainian letters, so on an `en` instance it is all dropped and the backfill loops forever.
- **Ukrainian assumptions.** Title readability, alternative-title countries, release-country order, the Wikipedia host, the biography language, the placeholder pattern, slug locales and video languages all assume Ukrainian.
- **Default catalog policy.** The seed `0046` hides several Asian markets, which needs a profile-based default policy.
- **Backups.** A restore can mix languages, which needs a pinned language.

Until then every instance has Ukrainian content, and "where to watch" works for any region.

## Plan

Each step is an issue. Its pieces are sub-issues, one reviewable PR each.

| Step | Issue | Pieces | Needs |
| --- | --- | --- | --- |
| A | #658 | sitemap index, paginated sitemap API, 5xx on failure | none |
| 1 | #649 | 1a profile core and `/meta/instance` · 1b self-host and CLI · 1c storefront provider and time-zone refactor · 1d indexing | none |
| 2 | #650 | 2a missing-data fix (ships first) · 2b keep profile regions · 2c eligibility regions with dry-run diff · 2d backfill (later) | 1 (2a: none) |
| 3 | #651 | 3a columns, index, upsert, dead methods removed · 3b tracks and pack provider mapping · 3c read model | none |
| 4 | #652 | 4a watch API · 4b storefront block and hero line | 1, 2, 3 |
| 5 | #653 | 5a sources, tokens, registration · 5b pass lifecycle and batches · 5c matching and apply worker · 5d safety, expiry, alerts, fake-pack e2e | 2c, 3 |
| 5u | private | Ukrainian pack: Kyivstar TV, then Sweet.tv, then MEGOGO | 5, legal check |
| 6 | #654 | 6a availability table, baseline, sweeper · 6b `on_streaming` from offers, subscription region and language · 6c `language_available` | 1, 2, 3; 6c needs 5 |
| 7 | #655 | 7a watch subpages · 7b `llms.txt` | A, 1, 3, 4 |
| B | #659 | content language (Looking into) | 1 |

Merge order: 2a → A → 1a–1d → 3a–3c → 2b–2c → 4a–4b → 5a–5d → 6a–6c → 7a–7b. 5u runs in parallel after 5d. 2d and everything in "later" wait until Ratingo takes off.

Every piece documents its new tables in this README before merge.

## Consequences

- **ratingo.top keeps today's catalog and indexing.** `eligibilityRegions` and `publicIndexing` default to the current behaviour, and the old availability response stays for the web-client.
- **Language groups need a pack with tracks.** Only ratingo.top shows Ukrainian audio. A self-host instance shows services and access types unless it runs a pack.
- **The ingest API is public.** It is hardened as such and closed at the edge on Cloud.
- **The offers migration is one-way** once pack rows exist.
- **Self-host has no telemetry**, so source health is visible only through `ratingo source list`.

## Open questions

1. Later: which diaspora countries Cloud adds to `regions`.
2. Whether voice-over counts as "in Ukrainian" next to dubbing, or forms its own group.
3. Whether AI search bots may crawl ratingo.top (a Cloudflare dashboard setting).
4. Later: whether to publish an open example pack beyond the fake one used in tests.
5. Why only about 3.8k shows reach `ingestion_status = 'ready'`, against about 35k movies.
