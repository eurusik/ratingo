# Provider module: where to watch by region and language (ADR-002)

> Status: **Proposed** · Date: 2026-12-10 · Tracking: #96
>
> Where to watch a title in the viewer's region, and whether it has audio or subtitles in the viewer's language. It works for any country with a TMDB key alone. A Ukrainian pack with scrapers of local services is an optional module: on in Cloud Ratingo (ratingo.top), off by default in Self-host Ratingo.

---

## Context

- **Traffic.** Google search is the biggest source of new people and of sign-ups (GA, 16.11–9.12). People land on a title page, stay 10–30 seconds and leave. The question they bring is "where can I watch this, in my language". Today the page does not answer it.
- **Competitor.** getshows.io leads with Ukrainian audio per service. Its data comes from its own scrapers of each Ukrainian service, plus TMDB, TVmaze and Wikidata. It is a cloud-only Laravel monolith.
- **Self-host.** The same product runs at home. A viewer in London needs UK services in English, not Ukrainian dubbing. Today uk, UA and Kyiv are hardcoded.

## What exists today

- `provider_registry`, `provider_mappings`, `provider_unmapped` and `media_watch_offers` (`database/schema/provider.ts`). Offers come only from TMDB.
- `TmdbMapper.extractProviders` keeps only UA and US. Other countries in the same TMDB response are dropped before they are stored.
- `upsertManyByRegions` deletes every offer of a region and inserts the new ones. Nothing filters by source, so a second source would be wiped on every TMDB sync.
- The unique index `media_watch_offers_uniq` has no source column.
- `watch-offers.query.ts` filters by `AVAILABILITY_REGIONS`. The mapper picks UA, and falls back to US with `isFallback`.
- The policy engine reads offers without region and without `tmdb_provider_id`. Making the column nullable and adding sources does not affect it.
- `on_streaming` exists in `subscription_trigger`, but nothing produces it.
- Availability is per title. Nothing is per season.
- Content text has one language (`title`, `overview`). `DEFAULT_LANGUAGE = 'uk-UA'` is sent on every TMDB call. Slugs come from the localized title and are not rewritten on re-sync.
- `users.preferred_region` and `preferred_language` are saved by settings and read by nothing.
- Title page SSR is anonymous: tokens live in localStorage. Cloudflare caches HTML for 5 minutes and skips the cache only for the `ratingo-locale` and `ratingo_tracking` cookies.

## Decision

### 1. Instance profile

- One `InstanceProfile`:
  - `contentLanguage`;
  - `homeRegion`;
  - `regions` (home is always included);
  - `timeZone`;
  - `publicIndexing`.
- It is read from env (`CONTENT_LANGUAGE`, `HOME_REGION`, `EXTRA_REGIONS`, `TIME_ZONE`, `PUBLIC_INDEXING`). The self-host setup page fills them in. The defaults are today's values, so ratingo.top does not change.
- Content language is chosen once per instance. Changing it later means a full re-sync, which v1 does not support. The setup page says so.
- The UI locale (uk, en) stays separate.
- These read the profile instead of constants: `DEFAULT_LANGUAGE`, `DEFAULT_REGION`, `PRIMARY_REGION`, `FALLBACK_REGION`, `AVAILABILITY_REGIONS`, the storefront `SERVICE_TIME_ZONE`, the slug locale and the job-failure day time zone.
- Fallback text language is `contentLanguage`, then `en`.
- The storefront reads the profile at runtime from `GET /meta/instance`, because the image is prebuilt.

### 2. Regions

- `extractProviders` keeps every country in `profile.regions`. TMDB already sends all countries in one response, so this adds no calls.
- Cloud stores UA plus countries with many Ukrainians. The list is an open question. Row growth is measured on dev first.
- A user's `preferredRegion` can only be one of `profile.regions`.
- No US fallback. A region with no offers says so.

### 3. Offers per source

- `media_watch_offers` gets these changes:
  - add `source text not null default 'tmdb'`;
  - add `external_id`;
  - add `first_seen_at`;
  - add `last_seen_at`;
  - make `tmdb_provider_id` nullable;
  - add `source` to the unique index.
- Each source replaces only its own rows, deleting by `(media, region, source)`.
- Sources are merged when offers are read. For each field the richer source wins: audio and deep links come from a scraper, availability from any source.
- The policy engine counts scraper offers as "on this service" with no extra filter.
- Language detail lives in its own table, so it can describe a whole title or one season:

```text
watch_offer_tracks
  offer_id            uuid  -> media_watch_offers.id
  season_number       int   null means the whole title
  audio_languages     text[]
  subtitle_languages  text[]
  audio_kind          text  dub | voiceover | original | unknown
```

### 4. Sources and packs

- `WatchSource` contract:
  - `id`;
  - `regions`;
  - `tier` (`official` or `scraper`);
  - `capabilities` (offers, audio, subtitles, quality, deepLink);
  - `requires`;
  - `discover()`;
  - `fetch(ref)`.
- Pack `global` is always on. It has `tmdb`, and later an optional `itunes`.
- Pack `ua` is off unless `WATCH_PACK_UA=true`. It has `kyivstar`, then `sweettv`, then `megogo` (availability only).
- Gating follows the existing pattern:
  - a config with `*_DISABLED_REASON`;
  - `isConfigured()` on the port;
  - `requiredEnv` on the scheduled job;
  - `workerOnly(...)` for processors.
  The module is always imported, and a source that is not configured stays silent.
- One BullMQ queue per source with a polite limiter, like `ratings-backfill`. The work waits on the network, not the CPU, so one worker replica copes.
- Kyivstar has about 7.4k sitemap URLs. At 30 requests a minute a full pass takes about 4 hours. After that only pages with a newer `lastmod` are fetched.

### 5. Matching

Links are stored in this table:

```text
source_title_links
  source          text
  external_id     text
  media_item_id   uuid
  season_number   int   null
  confidence      real
  method          text  imdb | tmdb | fuzzy | manual
  locked          bool
```

Self-host has no admin, so the rules are automatic:

- An IMDb or TMDB id match is accepted.
- A fuzzy match is accepted only if all of these hold:
  - same type;
  - same year;
  - a single candidate;
  - confidence ≥ 0.92.
- Anything else is stored as `unmatched` and never shown.

Corrections:

- Cloud exports the `unmatched` count to Grafana. A review page in admin comes later, once the volume is known.
- Wrong-audio reports (#41) become `locked` manual links.

### 6. Availability events

- State per `(media, region)` goes `unavailable → available` only after the offer is seen in two syncs in a row, or after 24 hours. A return after a gap shorter than 14 days is not a new event.
- The same state machine runs per `(media, region, language)`.
- A state change enqueues `notify-availability` on the `user-notifications` queue, following the `PersonWorkNotifier` pattern: claim with a dedup marker, then a sweep job.
- Triggers are `on_streaming` (existing, unused) and a new `language_available`. Each one fires once per subscription.
- The same state changes feed "what changed since your last visit" (#624).

### 7. Title page and cache

- SSR renders the instance default: home region and content language. This is what Googlebot sees.
- No new server cookie, so the Cloudflare rule stays as it is.
- If a viewer's region or language differs from the profile, the client fetches `GET /catalog/{type}/{slug}/watch?region=&lang=` after hydration. `api.ratingo.top` is not cached at the edge. Guests keep their chosen country in localStorage.
- The block has three groups:
  - "in your language": dubbing first, then voice-over;
  - "subtitles only";
  - "other".
- The language groups show only when the title's language differs from the viewer's and the source knows the tracks. When a source does not say, the UI says "audio language not stated" instead of "not in your language".
- One line under `RatingsPanel` shows 2–3 logos and a summary such as "in Ukrainian on 2 services", and links to the block. The skeleton mirrors it.

### 8. SEO

- **Sitemap index.** Split by type into files of up to 10k URLs. Today one file holds about 39k URLs, against a 50k limit.
- **Watch subpages.** `/movies/{slug}/watch` and `/shows/{slug}/watch` exist only when the home region has offers; otherwise they return 404 and stay out of the sitemap. They revalidate every 600 seconds. The existing `/movies/*` Cloudflare rule already covers them.
- **`llms.txt`.** Served from `app/llms.txt/route.ts`, not under `/api`, which is proxied.
- **Self-host indexing.** `PUBLIC_INDEXING=false` by default, so `buildRobots` returns `disallow: /`.

## Plan

| #     | Step                                                                     | Cloud                 | Self-host                 | Needs |
| --- | ------------------------------------------------------------------------ | --------------------- | ------------------------- | ----- |
| 0 (#649) | Instance profile, constants read from it, `/meta/instance`               | unchanged             | region and language set at setup | none  |
| 1 (#650) | Store all profile regions, drop the US fallback                          | UA and diaspora       | home and extra regions    | 0     |
| 2 (#651) | Offers per source, `watch_offer_tracks`, replace scoped to source        | none                  | none                      | none  |
| 3 (#652) | Watch API, title block, hero line, client override                       | yes                   | yes, TMDB data only       | 1, 2  |
| 4 (#653) | `WatchSource`, matching, `ua` pack: Kyivstar, then Sweet.tv              | yes                   | opt-in                    | 2     |
| 5 (#654) | Availability state, `notify-availability`, `on_streaming`, `language_available` | yes            | yes                       | 2     |
| 6 (#655) | Sitemap index, watch subpages, `llms.txt`                                | yes                   | off                       | 3     |

## Consequences

- **The language groups need the `ua` pack.** Without it, TMDB offers carry no audio data, so the groups stay hidden. That is the case for every self-host instance that does not turn the pack on.
- **Scrapers break when a site changes.** Each source gets contract tests on recorded responses. Offers are never deleted when a fetch fails; they just go stale. A daily check alerts the "Ratingo Telegram" receiver when a source's row count or match rate drops sharply.
- **Content language is fixed per instance.** Switching it is a migration, not a setting.
- **More regions mean more rows.** Cloud growth is measured before rollout.

## Open questions

1. Which diaspora countries Cloud stores.
2. Whether voice-over counts as "in Ukrainian" next to dubbing, or forms its own group.
3. Whether AI search bots may crawl ratingo.top. Today Cloudflare's managed robots.txt blocks them; this is a dashboard setting, not code.
4. Why only about 3.8k shows reach `ingestion_status = 'ready'`. The sitemap filter is the same for movies and shows.
