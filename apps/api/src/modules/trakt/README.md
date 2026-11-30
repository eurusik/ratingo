# Trakt module

Leaf module for the Trakt API. It exposes three ports through `public/`:

- `TRAKT_RATINGS_PORT`: ratings, watchers and episode data by TMDB id
- `TRAKT_LISTS_PORT`: trending movies and shows, anticipated shows
- `TRAKT_RATE_LIMIT_PORT`: the shared limiter every Trakt call goes through (2 requests per second)

## Running without Trakt

`TRAKT_CLIENT_ID` is optional. `trakt.config.ts` trims it and treats a blank value as unset.

Without a client id, `TraktModule` provides `DisabledTraktRatingsAdapter` and `DisabledTraktListsAdapter` instead of the live adapters. They make no requests and answer "unknown":

- ratings, stats and episode data: `null`
- watchers by TMDB id: a map with `null` for every requested id
- trending lists: `[]`; anticipated shows: `null`

Callers already treat these as "keep what is stored", so nothing in the database is overwritten. The scheduled jobs that only talk to Trakt (`snapshots`, `anticipatedShows`) declare `requiredEnv: TRAKT_CLIENT_ID` and stay off, and the scheduler logs `scheduler.job.disabled` with the reason. The disabled ratings adapter logs `trakt.disabled` once at startup.
