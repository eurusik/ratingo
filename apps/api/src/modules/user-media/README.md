# User media module

A user's own library: state and rating per title (`user_media_state`), watched episodes (`user_episode_progress`), imports from other trackers, and the owner-only `/me/*` lists. Most of the module predates this README; for now it documents only the "up next" read.

## Up next: `GET /me/up-next?limit=10`

The home-page carousel "next episode". It lists the shows the signed-in user is watching that have an aired, unwatched next episode, so the card can mark it watched with one tap (`POST /user-media/episodes/:id/watch`). One request gives the card and its toasts everything they need. The storefront loads it client-side, because the home HTML is cached at the edge. Cloud and self-host behave the same: there are no external calls.

### Which shows

- State `watching` or `caught_up` (`UP_NEXT_STATES`). Paused and dropped shows are left out, and so are deleted media items.
- The next episode is the first unwatched one after the last watched episode, by season and episode number. Specials (season 0) are never the next episode.
- That episode must have aired (`hasEpisodeAired`): a null air date means not aired.

### Item fields

| Field            | Meaning                                                                                                                                                                                                                                                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `mediaSummary`   | `id`, `type`, `title`, `slug`, `poster`                                                                                                                                                                                                                                                                            |
| `episode`        | `{ id, season, episode, airDate }` of the next episode                                                                                                                                                                                                                                                             |
| `isNew`          | The episode aired in the last 7 days (`UP_NEXT_NEW_EPISODE_WINDOW_MS`) and after `lastWatchedAt`                                                                                                                                                                                                                   |
| `remainingAired` | Aired unwatched episodes from this one onward (same season and a later episode, or a later season; no specials). Episodes the user skipped before it don't count, so `1` means this is the latest aired episode and the tap catches the user up to it. The state may stay `watching` because of those earlier gaps |
| `nextAirDate`    | Air date of the first episode that has not aired yet, or null                                                                                                                                                                                                                                                      |
| `isSeasonFinale` | No later episode is stored in the same season, and the episode number reaches the season's `episode_count` when that is known. The second condition keeps a season that is still airing from flagging its latest listed episode                                                                                    |
| `lastWatchedAt`  | Latest `watched_at` of the show, or null if nothing has been watched                                                                                                                                                                                                                                               |

`total` counts every show with an aired next episode. `limit` is 1 to 20, default 10.

### Order

`compareUpNextItems` in `domain/policies/up-next.policy.ts` (the fast-check properties are in `up-next.policy.property.spec.ts`):

1. New items first, newest air date first.
2. The rest by `lastWatchedAt`, latest first. Shows with no watched episode come last.
3. On equal `lastWatchedAt` (bulk-imported history shares one `watched_at`), the show whose next episode aired later comes first.
4. Then the media item id.

`user_media_state.updated_at` is not a fallback: the caught-up listener and rating changes also move it, and it is bookkeeping, not business time.

### Shape

- `UpNextService` takes `now` from `CLOCK_PORT`, reads candidates through `UP_NEXT_READER_PORT` and passes them to the pure `buildUpNext`. That function filters on airing, sets `isNew`, sorts, counts `total` and cuts the page.
- `UpNextQuery` (`infrastructure/queries/up-next.query.ts`) is one SQL statement. It reads the user's candidate shows, then reads their episodes once, with the season number and the user's watch row. From that it computes the last watched position, `lastWatchedAt`, `nextAirDate`, the next episode (`DISTINCT ON`, with `remainingAired` as a window count over the same rows) and `isSeasonFinale`. `next_episodes` is `MATERIALIZED`: inlined, the planner re-ran it once per show (about 790 ms instead of about 50 ms). The next-episode rule matches `continuePointSql`, which the "Моє" page still uses.
- Measured on a synthetic user with 150 watching shows of about 145 episodes each (13k watch rows): about 60 ms, all index scans, no new index. A correlated subquery per show took 808 ms.

## Title search in lists: `q` on `/me/history`, `/me/caught-up`, `/me/paused`, `/me/dropped`

With `q`, the list keeps only the viewer's titles that match it and orders them by relevance first, then by the list's own order. Saved items (`/saved-items/*`) and subscriptions use the same rules. Matching and relevance come from `modules/shared/title-search`, the same as the catalog search (see the catalog README, «Hybrid Search»), with one difference: a fuzzy match is kept only when nothing in the same list matches strongly. The filter checks that with a `NOT EXISTS` over the same list (same user, states and type), which Postgres runs once per query, so a page and its count always agree.
