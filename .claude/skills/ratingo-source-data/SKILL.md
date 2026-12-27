---
name: ratingo-source-data
description: Add or change data that Ratingo takes from TMDB, Trakt, TVMaze, OMDb, MDBList or Wikipedia - a new source or field, episode pairing, titles, air dates, ratings. Use when a title shows wrong, missing or doubled data, and for any change in sync, backfill or a provider adapter.
---

# Data from external sources

Rules: `.claude/rules/api-data.md` (upserts, external HTTP, dates). How the sources are merged: the ingestion part of `apps/api/src/ARCHITECTURE.md`.

## Find the cause first

1. Take a real title from the report and its TMDB id. Compare what each source answers with what we store and what the page shows. The wrong value has one of these causes: the source is wrong, we paired or merged it wrongly, a later run overwrote it, or a cache still holds the old one
2. Keep the real answer as the test case: the smallest fixture that shows the problem, with the title and its TMDB id in the spec name
3. Look for the opposite case before writing the rule. A rule that fixed one show broke others: a season tail that was right for one show added 1,434 episodes to a daily show (`a24c7e9`, then `d63f18e`)

## Change every path

The same rule usually runs in several places. Search for the function name and check each:

- sync (`sync-media.service.ts`, `episode-merge.service.ts`)
- backfill and refresh (`application/pipelines/*backfill*`, `*refresh*`, `align-show-episodes.pipeline.ts`)
- the SQL twin of a TypeScript rule in `src/database/*-conditions.ts`. Both change together, with a spec for both
- the version constant, when stored results must be computed again (episode alignment has one)

The align job once looked shows up differently from sync, so shows without an IMDb id were never repaired (`7a65b81`).

## A new source or request

1. A config in `src/config` and an entry in `external-providers.catalog.ts`
2. A port in `domain/ports` that returns our types, and an adapter that hides the source's own shape
3. `ResilientHttpClient`, plus a limiter when the source has a quota: `TRAKT_RATE_LIMIT_PORT` for Trakt, `SlidingWindowRateLimiter` as in `tvmaze.adapter.ts`
4. Three different answers: a value, "the source does not have it" (404), and "the source failed". A failure keeps what is stored
5. Key failures go through `emitExternalApiFailure`; add the source to `EXTERNAL_API_PROVIDER`, `MONITORED_PROVIDER` and its health check
6. A self-hosted copy may have no key: the feature is absent there, not broken. See `disabled-trakt.adapter.ts`
7. Count the requests: titles × runs per day against the quota. Ask only for titles that can have the data

Where to store it: display data we never join goes to `entity_docs`, data we filter or join goes to tables. The reasons are in `modules/entity-docs/README.md`.

## Check on real data

- Unit and property specs for the rule: null, empty, a repeat, one source missing, sources that disagree
- Run the new rule over many stored titles read-only, and list what would change. Read the list, not only the count. Without access to such data, say that it was not done
- Old rows don't fix themselves: say which run repairs them and when, or add a backfill (skill `ratingo-scheduled-job`)

## Done when

`ratingo-review` has no open findings, `verify` passed, and the title from the report is right.
