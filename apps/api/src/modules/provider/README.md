# Provider module: where to watch by region and language (ADR-002)

> Status: **Proposed, v2** · Date: 2026-12-10 · Tracking: #96
>
> Where to watch a title in the viewer's country, and whether it has audio or subtitles in the viewer's language. The base works for any country with a TMDB key alone. A Ukrainian pack that reads local services is optional: on in Cloud Ratingo (ratingo.top), off by default in Self-host Ratingo.
>
> v2 follows a review of v1 against the code. It fixes four wrong facts and about fifteen design gaps. The biggest changes:
> - offers are upserted instead of deleted and re-inserted;
> - availability state gets its own table;
> - the policy engine is limited to the home region;
> - the profile is stored in the database;
> - content language moves to its own epic.

---

## Context

- **Traffic.** Google search is the biggest source of new people and of sign-ups (GA, 16.11–9.12). People land on a title page, stay 10–30 seconds and leave. Their question is "where can I watch this, in my language", and the page does not answer it.
- **Competitor.** getshows.io leads with Ukrainian audio per service. It reads each Ukrainian service with its own scrapers, plus TMDB, TVmaze and Wikidata. It runs only in the cloud.
- **Self-host.** The same product runs at home. A viewer in London needs UK services, not Ukrainian dubbing. Today uk, UA and Kyiv are hardcoded.

## What exists today

### Offers

- Offers live in `media_watch_offers` (`database/schema/provider.ts`), next to `provider_registry`, `provider_mappings` and `provider_unmapped`.
- Offers come only from TMDB. `NormalizationService` writes them during the TMDB sync.
- `TmdbMapper.extractProviders` keeps only UA and US. Other countries in the same TMDB response are dropped.
- The repository deletes and re-inserts offers. There are five delete sites in `media-watch-offers.repository.ts`, at lines 51, 107, 118, 247 and 260. None of them filters by source.
  - Every sync gives each row a new id.
  - `managedRegions` (UA, US, plus every region in the payload) are cleared when a sync has no offers for them.
- `tmdb.adapter.ts:188,243` returns `watchProvidersRaw: {}` when localized data is missing. `sync-media.service.ts:535` treats that as "no providers" and clears the regions.
- The unique index `media_watch_offers_uniq` has no source column. `provider_mappings` and `provider_unmapped` are keyed by TMDB provider id. Unmapped tracking only covers UA and US, flatrate and free.

### Reading offers

- `watch-offers.query.ts` filters by `AVAILABILITY_REGIONS` and has no `ORDER BY`.
- The mapper picks UA, falls back to US with `isFallback`, and dedupes by `offerType:providerId`, keeping whichever row comes first.
- The policy engine reads offers through `getOffersForMediaBatch` with **no region filter**. A title that is on a provider anywhere counts as "on that provider".

### Notifications

- `on_streaming` is live, for movies only. `movie-release-triggers.ts:26` creates the subscription. `movie-release-notifier.service.ts` claims it once, from TMDB's digital release date (`isNull(last_notified_at)`). `RELEASE` claims skip users who have an active `on_streaming` in the same window.

### Language and region

- Content text has one language. `DEFAULT_LANGUAGE = 'uk-UA'` is sent on TMDB calls by default.
- Many more places are Ukrainian-specific, for example:
  - episode text filtering (`shared/episode-text/episode-text.ts`), which only accepts Ukrainian letters;
  - title readability;
  - alt-title countries;
  - release-country order;
  - `uk.wikipedia.org` for biographies;
  - the slug locale;
  - the default catalog policy seed `0046`, which blocks JP, KR, IN, TR and others.
- `users.preferred_region` and `preferred_language` are edited in settings and returned by `/me`. Nothing on the backend uses them.

### Storefront

- Title pages read the `ratingo-locale` cookie, and show pages also read `ratingo_tracking`, so the pages are dynamic. Only fetches are cached (`DETAILS_CACHE`, 600 s, in-memory LRU). Auth tokens live in localStorage, so the HTML carries no user data.
- Cloudflare caches that HTML for 5 minutes and skips the cache only for those two cookies. This rule is in the Cloudflare dashboard, not in the repo.
- `SERVICE_TIME_ZONE` is a module constant imported by client components and module-level `Intl` formatters. `SITE_LANGUAGE`, the manifest `lang`, the Open Graph locale and the settings `DEFAULT_REGION` are hardcoded.
- `app/robots.ts` and `app/sitemap.ts` read no request data, so Next renders them at build time. `IS_PRODUCTION_SITE` drives robots, GA and Clarity.
- The sitemap is one file of about 39k URLs, against a 50k limit. The API sitemap endpoints are not paginated. A failed fetch becomes an empty list (`orEmpty`).

### Self-host

- The launcher passes only an explicit list of env variables to the API and the storefront (`selfhost/src/infrastructure/command.ts:25`, `service-environment.ts`).
- `ratingo update` keeps only the variables on an allow-list (`cli/src/domain/container-plan.ts:3`).
- `settings.json` is checked strictly, and a mismatch stops the launcher.
- Self-host exports no telemetry.

### Infrastructure

- `ResilientHttpClient` always ends in `response.json()`.
- The scheduler's `requiredEnv` only checks that a variable is set, not its value.

## Decision

### 1. Instance profile (region, not content language)

Content language turned out to be a separate, much larger change (see "Content language" below). "Where to watch" does not need it. This profile covers region and time only.

- `InstanceProfile`:
  - `homeRegion`;
  - `regions` (home always included, deduplicated);
  - `timeZone`;
  - `publicIndexing`.
- **Storage.** The profile lives in the database (an `instance_settings` row), so a backup carries it. Env values (`HOME_REGION`, `EXTRA_REGIONS`, `TIME_ZONE`, `PUBLIC_INDEXING`) only seed it on first start, or change it on purpose. They are validated with Joi: region codes are ISO 3166-1, and the time zone must be in `Intl.supportedValuesOf('timeZone')`.
- **Defaults.** UA, `[UA, US]`, Europe/Kyiv. Cloud behaviour does not change.
- **Self-host:**
  - The profile becomes an optional block in `SelfhostSettings`. Old `settings.json` files without it are still valid and get the defaults written on first start.
  - The setup page asks for country and time zone.
  - `buildApiEnvironment` and `buildSiteEnvironment` pass the profile on.
  - The CLI adds the new variables to `SETTINGS_FROM_SHELL`.
  - There is also a settings page section to change regions later. Region is safe to change.
- **API.** The profile is a `registerAs('instance')` config, injected as a plain value.
  - Domain functions receive it as an argument, never from `process.env`. This applies to the release-country order, the region lists and `TmdbMapper` (moving from static members to an injected instance).
  - Fast-check tests run over several profiles.
  - Swagger enums built from `AVAILABILITY_REGIONS` become plain `string`, validated at runtime, so `contracts:update` does not depend on the local env.
- **Storefront:**
  - The root layout reads `GET /meta/instance` once through `cache()` and a 300 s Data Cache, with a short timeout. It falls back to the last good value, then env, then defaults. It never throws.
  - A `InstanceProfileProvider` passes the profile to client components. `SERVICE_TIME_ZONE` stops being an exported constant, and `Intl` formatters take the zone as an argument, with the zone in their cache key.
  - `robots.ts`, the sitemap routes, `manifest.ts` and `llms.txt` use `dynamic = 'force-dynamic'`.
  - `PUBLIC_INDEXING` replaces `IS_PRODUCTION_SITE` for robots only. GA and Clarity keep `IS_PRODUCTION_SITE`.
- **Viewer language** for the watch block is the user's `preferred_language`, else the UI locale. It does not depend on the catalog's content language.

### 2. Regions

- `extractProviders` keeps every country in `profile.regions`. This adds no TMDB calls. It does add one `provider_mappings` query per extra region per sync; that is acceptable, and resolving all regions in one query is better.
- New regions need data for titles already in the catalog. A TMDB-only `backfill-watch-providers` job on the `backfill` queue makes one `/watch/providers` call per title. A full re-sync on the `ingestion` queue would take about 21 hours.
- **Policy.** `getOffersForMediaBatch` and the dry-run repository take `homeRegion`. Catalog eligibility stays based on the home region only.
- **Unmapped tracking** covers every profile region.
- **No US fallback.** `isFallback` is removed from the response. Existing US rows on Cloud stay, because US is in Cloud's regions.
- **User region.** A user's region must be one of `profile.regions`. A stored value outside the list falls back to the home region when read. The settings region list comes from the profile.
- **Cloud regions** are UA plus diaspora countries. Row growth is measured on dev first.

### 3. Offers: upsert per source

The write model changes from delete-and-insert to upsert.

- **New columns on `media_watch_offers`:**
  - `source text not null default 'tmdb'`. This is a metadata-only change on PG ≥ 11, with no `UPDATE`.
  - `external_id text not null default ''`. TMDB uses `''`, scrapers use their page id.
  - `first_seen_at timestamptz`, nullable, backfilled from `updated_at`.
  - `last_seen_at timestamptz`.
  - `tmdb_provider_id` becomes nullable. Domain types, DTOs and `findByTmdbProviderId` follow.
- **Unique key:** `(media_item_id, provider_id, COALESCE(variant_id,'standard'), distribution_channel, offer_type, region, source, external_id)`. Building it blocks offer writes for a few seconds during the migration. The migration is one-way: rolling back to the old index fails once scraper rows exist.
- **Writes.** Each sync upserts what it saw: insert keeps `first_seen_at`, conflict sets `last_seen_at = now()` and updates the fields. Then it removes rows of the same scope that were not seen.
  - **Scope** for TMDB is `(media, source='tmdb', region)`. For scrapers it is `(source, external_id)`.
  - **All five delete methods** take a required `source`. Each gets a test that rows from another source survive.
  - **No-data responses.** A TMDB response without real provider data (the `{}` fallback) does not remove anything. The adapter returns `undefined` there.
- **Language tracks.** Offer ids are now stable, so `watch_offer_tracks` can reference `offer_id` with `ON DELETE CASCADE`. A track is deleted only when its offer really disappears. The writer replaces an offer's tracks in the same transaction as the offer.

```text
watch_offer_tracks
  offer_id            uuid  -> media_watch_offers.id, cascade
  season_number       int   null means the whole title
  audio_languages     text[]
  subtitle_languages  text[]
  audio_kind          text  dub | voiceover | original | unknown
  unique nulls not distinct (offer_id, season_number)
```

- **Provider mapping for other sources.** `provider_mappings` and `provider_unmapped` gain `source` and `external_provider_id`, keyed by `(source, external_provider_id, region)`. TMDB rows keep `source='tmdb'`. Every scraper provider gets a `provider_registry` row.
- **One read model.**
  - All readers go through one repository read: the watch block, provider facets (`providers.query.ts`), the public catalog and the policy input.
  - It dedupes by `(provider, offer_type, channel)`. Each field is filled from the highest-ranked source that has it: scrapers outrank TMDB for links and tracks. Ordering is `(provider priority, source rank, id)`, so the result is the same every time.
  - Policy treats a scraper offer without a variant as standard tier. If TMDB says ads tier for the same provider, TMDB's tier wins.

### 4. Availability state and notifications

**State.** Its own table, updated in the same transaction as the offer upsert, with the row locked (`SELECT … FOR UPDATE` on `(media, region)`):

```text
media_availability
  media_item_id, region, language (null for "any")
  state              pending | available | unavailable
  pending_since, available_since, unavailable_since
  last_event_at
  primary key (media_item_id, region, coalesce(language, ''))
```

**Evaluation.**
- The state is computed from the merged read model, not per source.
- `unavailable → pending` when an offer appears.
- A sweeper job moves `pending → available` once the offer has been there for at least 12 hours.
- `available → unavailable` only after 3 days without any offer. A return within 14 days of disappearing makes no new event.

**Rollout.**
- A baseline migration fills the table from current offers with `last_event_at = null`. No events are emitted for that state, so existing subscribers get no flood on day one.

**Movies.**
- `on_streaming` stays the one trigger for "you can watch it now".
- `MovieReleaseNotifier` claims it on whichever comes first: the TMDB digital release date, or `available` in the subscriber's region.
- It shares the existing `last_notified_at` marker, so it is never sent twice.

**Shows.**
- A show is "available" when any season has an offer.
- New seasons stay with the existing `new_season` trigger.

**Language.**
- `language_available` is a new trigger. It fires when `(media, region, language)` becomes available, once per subscription and language.
- Region and language are stored on the subscription when it is created: the user's preferences, or the instance defaults when those are empty.
- The dedup payload includes region and language.
- The migration adds the enum value and compares it as `trigger::text` in any later statement of the same migration.

**Delivery.**
- A state change enqueues `notify-availability` on `user-notifications`, following the `PersonWorkNotifier` pattern: claim, then sweep.
- The same state changes feed "what changed since your last visit" (#624).

### 5. Sources and the Ukrainian pack

**Module.** A new `watch-sources` module owns:
- the `WatchSource` port;
- the source registry;
- crawling state;
- matching;
- the per-source workers.

It depends on `provider` and `catalog` through their `public/` barrels. Ingestion's scheduler reaches it only through its barrel. This avoids the cycle that putting sources into `provider` would create.

**`WatchSource` contract:**
- `id`, `regions`, `tier` (`official` or `scraper`);
- `capabilities` (offers, audio, subtitles, quality, deepLink);
- `discover(cursor)`;
- `fetch(ref)`, which returns offers **with** their tracks.

**Packs:**
- `global` is always on: `tmdb`, and later `itunes`.
- `ua` is optional: `kyivstar`, then `sweettv`, then `megogo` (availability only).

**Gating:**
- A config with a parsed boolean `WATCH_PACK_UA` and `WATCH_PACK_UA_DISABLED_REASON`.
- The scheduler gets a `requiredFlag` check that reads the value. Today's `requiredEnv` only checks that the variable exists.
- Processors sit behind `workerOnly(...)`.
- An unconfigured source logs one line with its reason at boot and stays quiet after that.

**HTTP:**
- `ResilientHttpClient` gets a `text` response mode.
- A scraper wrapper adds an honest User-Agent, per-host politeness, `Retry-After`, a `robots.txt` check and crawl delay.
- 403 and block pages count as source errors and do not mean "not available".
- Guest-session tokens (Kyivstar Vidmind) live in Redis with their expiry, not per process.

**Crawl state.** A `watch_source_pages(source, url, lastmod, fetched_at, status)` table. This gives a resume point after a deploy and lets the crawler fetch only changed pages.

**Safety:**
- A source replaces its offers only after a complete pass that looks sane: the row count is within 30% of the previous pass.
- Offers of a page that fails keep their `last_seen_at`.
- The read model hides scraper offers whose `last_seen_at` is older than 14 days.
- A full re-check runs weekly, because `lastmod` can lie.

**Side effects of a change.** When a source changes a title's offer set:
- a catalog policy evaluation is enqueued for that title;
- the title's watch data is revalidated in the storefront (`revalidateTag`).

**Ops checklist for every source:**
- `BullModule.registerQueue`;
- `APP_QUEUE_NAMES` in `offline-redis.ts`;
- queue metrics and `monitored-queues.catalog.ts`;
- an `EXTERNAL_PROVIDERS` entry with an optional-pack flag;
- `system-card:update`;
- jobIds without `:`;
- `removeOnComplete` and `removeOnFail`;
- a backlog alert threshold that tolerates a 4-hour pass;
- a Grafana rule on the "Ratingo Telegram" receiver for a drop in rows or matches. This works in Cloud only, because self-host has no telemetry.

**Legal, before any scraper ships:**
- Read each service's ToS and `robots.txt`, and record the result here.
- Honour `robots.txt` and the crawl delay.
- Decide whether the pack stays in this repo, off by default, or moves to a separate package that the image does not include. This is an open question.

### 6. Matching

```text
source_title_links
  source, external_id, season_number (null = whole title)
  media_item_id   uuid null
  status          matched | unmatched
  confidence      real
  method          imdb | tmdb | fuzzy | manual
  candidates      jsonb   for unmatched
  locked          bool    automatic matching never changes a locked row
  unique nulls not distinct (source, external_id, season_number)
  index (media_item_id)
```

**Automatic rules,** because self-host has no admin:
- An IMDb or TMDB id match is accepted.
- A fuzzy match is accepted only when type and year are the same, there is a single candidate and confidence is at least 0.92.
- Everything else is stored as `unmatched` and never shown. This includes titles that are not in the catalog at all; those count separately from real misses.

**Soft-deleted titles.** If the linked title is soft-deleted, the source stops writing offers for it.

**Cloud:**
- Grafana shows the `unmatched` count per source.
- A review page in admin comes later.
- Wrong-audio reports (#41) become `locked` manual links.

### 7. Title page

**Rendering:**
- SSR renders the home region with the viewer language taken from the UI locale. Googlebot sees exactly this.
- The server reads no new cookie and no new header (`Accept-Language` and geo headers included). A test fails if a new `cookies()` or `headers()` read appears under `app/(shell)/(details)/**`.

**Viewers outside the home region:**
- When the viewer's region is not the home region, the block and the hero line render a fixed-height skeleton until the client fetch returns. The home region's data is never shown first and then swapped.
- `GET /catalog/{type}/{slug}/watch?region=&lang=` is not cached at the edge.
- A guest's country is kept in localStorage and validated against `profile.regions`. On login the user's preference wins, and the guest value is cleared.

**Block groups:**
- In your language: dubbing first, then voice-over.
- Subtitles only.
- Other.

The language groups appear only when the title's original language differs from the viewer's and the source reports tracks. When a source does not say, the UI shows "audio language not stated".

**Hero line.** Under `RatingsPanel`, one line with 2–3 logos and a summary links to the block.

**Data and text:**
- The server watch fetch is keyed by `(type, slug)` for the home region only, with a trimmed payload. This keeps the in-memory cache bounded.
- The new strings go into both `uk.json` and `en.json`.

### 8. SEO

**Sitemap index.** This comes first, because it does not depend on offers.
- `/sitemap.xml` becomes a route handler that returns a `<sitemapindex>`.
- Each chunk is `app/sitemap/[id]/route.ts`, at most 10k URLs.
- The API sitemap endpoints get cursor pagination and a count endpoint.
- A failed chunk returns 5xx and logs a `warn`. It never returns an empty list.

**Watch subpages** `/movies/{slug}/watch` and `/shows/{slug}/watch`:
- **Existence.** Decided in `generateMetadata` and the page before any Suspense boundary, with no route-level `loading.tsx`. This keeps the 404 a real 404; check it with `curl -I` on a built server. The skeleton goes inside the page, after the existence check.
- **Own page identity.** A title "Where to watch {title} in {country}", a description built from service names, `Offer` JSON-LD and a self-canonical.
- **Freshness.** Revalidation uses the title layout (`revalidatePath(path, 'layout')`) or a slug tag.
- **Sitemap entries** come from a bulk `catalog/sitemap/watch` endpoint with `offersUpdatedAt` as `lastmod`.

**`llms.txt`:**
- Served from `app/llms.txt/route.ts`, built from the profile.
- Returns 404 when `publicIndexing` is off.
- On ratingo.top it ships only after the AI-bot decision in Cloudflare. An `llms.txt` next to a robots.txt that blocks those bots contradicts itself.

## Content language (separate epic, not in this plan)

Switching the catalog's own language, for example English titles on a UK instance, is much bigger than one setting:

- **Episode text** is filtered to Ukrainian letters. On an `en` instance every episode title would be dropped and the episode backfill would re-queue forever.
- **Hardcoded Ukrainian choices** also cover:
  - title readability;
  - alt-title countries;
  - release-country order;
  - the Wikipedia host;
  - biography language;
  - the placeholder title pattern;
  - the genre slug locale;
  - video languages;
  - storefront SEO language.
- **Default catalog policy.** The seed `0046` blocks several Asian markets and allows 7 languages. A Japanese or Turkish instance would hide its own content. Seeding has to move to app code and use the profile.
- **Backups.** Restoring a backup made in one language into an instance in another mixes languages. The language must be stored with the data and pinned.

Plan: a `ContentLanguageRules` value object (script test, placeholder pattern, biography source, wiki host, alt-title countries, release order, slug locale), built from a pinned content language and passed into the pure functions. This is tracked as its own "Looking into" issue. Until then every instance uses Ukrainian content, and "where to watch" still works for any region.

## Plan

| Step | Issue | What | Needs |
| --- | --- | --- | --- |
| A | #658 | Sitemap index, paginated sitemap API, no empty sitemap on failure | none |
| 1 | #649 | Instance profile: region, time zone, indexing; DB storage; self-host, CLI, storefront provider | none |
| 2 | #650 | All profile regions, TMDB watch-provider backfill, policy limited to home region, no US fallback, `{}` fix | 1 |
| 3 | #651 | Offer upsert per source, tracks, read model, provider mapping by source | none |
| 4 | #652 | Watch API, block, hero line, viewer region and language | 2, 3 |
| 5 | #653 | `watch-sources` module, crawl state, matching, `ua` pack (legal check first) | 3 |
| 6 | #654 | Availability table and baseline, `on_streaming` from offers, `language_available` | 3; language part needs 5 |
| 7 | #655 | Watch subpages, `llms.txt` | A, 4 |
| B | #659 | Content language (Looking into) | 1 |

## Consequences

- **Language groups need a source that reports tracks.** For Ukraine that is the `ua` pack. A self-host instance without it shows services and access types only.
- **Scrapers break when sites change.** Each source has contract tests on recorded responses, keeps old data instead of deleting it on failure, and is watched by a Cloud alert. On self-host nobody watches, so stale offers simply expire after 14 days.
- **The offers migration is one-way** once scraper rows exist.
- **More regions mean more rows,** and Cloud growth is measured before rollout.
- **Content language stays Ukrainian** for every instance until epic B.

## Open questions

1. Which diaspora countries Cloud stores.
2. Whether voice-over counts as "in Ukrainian" next to dubbing, or forms its own group.
3. Whether AI search bots may crawl ratingo.top. This is set in Cloudflare's dashboard, not in code.
4. Whether the `ua` pack lives in this repo, off by default, or in a separate package left out of the self-host image.
5. Why only about 3.8k shows reach `ingestion_status = 'ready'`, compared with about 35k movies. The `ready` filter is the same for both, and movies additionally drop unreleased titles.
