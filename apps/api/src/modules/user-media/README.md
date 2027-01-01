# User media module

A user's own library: state and rating per title (`user_media_state`), watched episodes (`user_episode_progress`), imports from other trackers, and the owner-only `/me/*` lists. Most of the module predates this README; for now it documents only the "up next" read.

## Up next: `GET /me/up-next?limit=10`

The home-page carousel "next episode". It lists the shows the signed-in user is watching that have an aired, unwatched next episode, so the card can mark it watched with one tap (`POST /user-media/episodes/:id/watch`). One request gives the card and its toasts everything they need. The storefront loads it client-side, because the home HTML is cached at the edge. Cloud and self-host behave the same: there are no external calls.

### Which shows

- State `watching` or `caught_up` (`UP_NEXT_STATES`). Paused and dropped shows are left out, and so are deleted media items.
- The next episode is the first unwatched one after the last watched episode, by season and episode number. Specials (season 0) are never the next episode.
- That episode must have aired (`hasEpisodeAired` on `airedFrom`): a null air date means not aired, and a date without a known hour counts from midnight in Kyiv.

### Item fields

| Field            | Meaning                                                                                                                                                                                                                                                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `mediaSummary`   | `id`, `type`, `title`, `slug`, `poster`                                                                                                                                                                                                                                                                            |
| `episode`        | `{ id, season, episode, airDate, airedFrom }` of the next episode                                                                                                                                                                                                                                                  |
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

`user_media_state.updated_at` is not a fallback: the new-episode listener and rating changes also move it, and it is bookkeeping, not business time.

### Shape

- `UpNextService` takes `now` from `CLOCK_PORT`, reads candidates through `UP_NEXT_READER_PORT` and passes them to the pure `buildUpNext`. That function filters on airing, sets `isNew`, sorts, counts `total` and cuts the page.
- `UpNextQuery` (`infrastructure/queries/up-next.query.ts`) is one SQL statement. It reads the user's candidate shows, then reads their episodes once, with the season number and the user's watch row. From that it computes the last watched position, `lastWatchedAt`, `nextAirDate`, the next episode (`DISTINCT ON`, with `remainingAired` as a window count over the same rows) and `isSeasonFinale`. `next_episodes` is `MATERIALIZED`: inlined, the planner re-ran it once per show (about 790 ms instead of about 50 ms). The next-episode rule matches `continuePointSql`, which the "Моє" page still uses.
- Measured on a synthetic user with 150 watching shows of about 145 episodes each (13k watch rows): about 60 ms, all index scans, no new index. A correlated subquery per show took 808 ms.

## New episode of a finished show

`NewEpisodeTransitionListener` listens to `SHOW_EVENTS.NEW_EPISODE` and returns a show to `watching` when an aired regular episode is still unwatched:

- every `caught_up` viewer
- a `completed` viewer only with at least one watched regular episode. An import that carries no episodes leaves the show `completed` with an empty progress, and that stays finished until the user marks episodes themselves

`GET /user-media/batch-ratings` returns the library state of each requested title in `states`, so the storefront cards tell a finished show from one being watched. `completedIds` stays for older clients.

## Title search in lists: `q` on `/me/history`, `/me/caught-up`, `/me/paused`, `/me/dropped`

With `q`, the list keeps only the viewer's titles that match it and orders them by relevance first, then by the list's own order. Saved items (`/saved-items/*`) and subscriptions use the same rules. Matching and relevance come from `modules/shared/title-search`, the same as the catalog search (see the catalog README, «Hybrid Search»), with one difference: a fuzzy match is kept only when nothing in the same list matches strongly. The filter checks that with a `NOT EXISTS` over the same list (same user, states and type), which Postgres runs once per query, so a page and its count always agree.

## Import review: `/user-media/import/review`

An import from another tracker leaves two kinds of items the user has to decide on. A title the background search could not find on TMDB stays in `import_pending_items` as `failed`, with the rating, notes and episodes from the file. A show that was linked as watched but came with no episode has unknown progress. The review lists both until the user deals with each, so nothing from the file is dropped without the user seeing it. Cloud and self-host behave the same; candidate search uses the instance's TMDB key.

| Endpoint                                 | What it does                                                                                                                                                                                                                                                                         |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /`                                  | `missingTitles` (failed items) and `showsWithoutProgress` (done show items still `completed`, with no episode in the file and none watched since), each up to 200, newest import first                                                                                               |
| `GET /:itemId/candidates?query=`         | TMDB titles in Ukrainian, most popular first, up to 6. Without `query` it searches the title from the file within its type; a typed `query` searches movies and shows. If one of the two searches fails, the other's results still come back                                         |
| `POST /:itemId/match` `{ tmdbId, type }` | Marks the item and its duplicates reviewed first, as the claim, then queues the chosen title down the same ingest and link path as the background import, so rating, notes and episodes land on it. If queueing fails, the marks are cleared and the item stays on the list          |
| `GET /summary`                           | Exact counts of what waits (`missingTitles`, `showsWithoutProgress`, same rules and duplicates as `GET /`, no 200 cap) and `hintDismissed`, for the hint on the watched list                                                                                                         |
| `POST /hint/dismiss`                     | Closes that hint for good: one row in `import_review_hint_dismissals` per user, repeating it does nothing                                                                                                                                                                            |
| `POST /:itemId/dismiss`                  | Takes a missing title or a show without progress off the list without importing it; anything else answers 409                                                                                                                                                                        |
| `POST /shows/watched` `{ itemIds }`      | Checks that every id is the user's before writing anything, then marks every aired regular episode of the eligible shows in chunks of 1000, with an unknown date; the usual state sync makes them completed or caught up. Items that are not shows waiting for progress are skipped and counted in the log |

- `reviewed_at` on `import_pending_items` marks an item as dealt with. Match, dismiss and the shows action set it on the item and on its duplicates from re-imports of the same file: a failed item with the same IMDb id or title and year, or a done item with the same media item, whatever the status of the item itself by then.
- Items of cancelled batches never show up and answer 404.
- A not-found entry that has a title but no IMDb or TMDB id, year or type cannot be searched in the background, so the import stores it straight as `failed` with reason `not_searchable` and the batch counters are refreshed at once. Only an entry with no title and no id is left out, because there is nothing to show for it.
- "Later" in the storefront is client state only: a postponed item stays on the list.

### Hint on the watched list

While something waits for review, «Моє › Переглянуті» shows one line above the search with the count and a link to the review. It disappears by itself once the review is empty. The cross closes it for good, on every device: `import_review_hint_dismissals` keeps one row per user (deleted with the user), and a new import does not bring it back. The bell notification below is the only other reminder.

### Notification when an import leaves something behind

The review page is easy to miss: the background search takes minutes and people close the import page before it ends. So once an import is finished and something waits for review, the user gets one `import_review` notification in the bell, which opens the review. It is the only channel and it never repeats. Cloud and self-host behave the same.

- `ImportCompletionService.refreshBatchAndSettle` replaces direct calls to `updateBatchCountersAtomic` in the resolve, link and review paths. When the batch comes back `completed`, it settles the user's finished imports.
- Settling starts with one `UPDATE` that sets `import_batches.review_notified_at` on every `completed` batch of the user that has none, but only while the user has no `processing` batch updated in the last 48 hours (`IMPORT_STALLED_AFTER_MS`, longer than the 24-hour ingest timeout). An import of more than 500 entries is several batches, so the last one to finish claims them all and the user gets one notification per import, not per batch. A batch stuck in `processing` for two days stops blocking.
- Only after the claim does it count what the claimed batches left, with the same conditions and duplicate rules as the review page: unreviewed `failed` items, and done shows still `completed` with no episode in the file and none watched. The notification names the source when every claimed batch with something left came from one source; when they came from several (most likely in the catch-up of old imports), it carries no source and the storefront titles it «Твій імпорт». The counts are the total across all of them. They cover only the claimed batches, so they can differ from the review page, which lists everything still waiting from every import. Nothing left means no notification; the claim stays.
- If storing the notification fails, the claim is cleared, so the next sweep tries again; if clearing fails too, it logs `import.completion.release_failed` at `error` and that notification is lost. The claim and the insert are two statements in two modules, so a process that dies between them loses the notification the same way. A batch that reopens when the user matches a title keeps its `review_notified_at` and never notifies again.
- The `link-pending-imports` sweep (every 2 minutes) settles up to 50 users, picked at random so a user who keeps failing does not hold the others back, with unclaimed batches that finished at least 2 minutes ago (`IMPORT_COMPLETION_USERS_PER_SWEEP`, `LINK_PENDING_IMPORTS_MIN_AGE_MS`); a failure for one user is logged and the sweep goes on with the next. That catches a batch that finished while creating it or when a process died between the counters and the claim, and it is the one-time catch-up after release: batches finished before `review_notified_at` existed are unclaimed, so each user with something still waiting gets one notification for all of them. Batches created by `createPendingBatches` with only `not_searchable` entries complete at once and are settled by this sweep; the sweep claims only batches that finished at least 2 minutes ago, which keeps it from claiming the first batch of an import whose later batches are still being created.
- `import_batches_unsettled_idx` (partial, on `user_id` where the batch is `completed` and unclaimed) keeps the sweep cheap once everything is settled.

### Entries created by an import

`bulkImport` sets `user_media_state.created_by_import` on the rows it inserts, for titles already in the catalog and for those linked later. A row the user already had keeps `false`, also when the import overwrites it, and an imported row keeps `true` after the user changes it: the flag says how the row appeared, not who touched it last. Only the `reporting` views read it, so that an import of hundreds of titles counts as one action in Veronica's digest. Migration `0080_imports_as_one_action.sql` marked the older rows: those of one user with the same `created_at` (only an import inserts several in one transaction), and those created while their background item was being linked. An old import of a single title that was already in the catalog cannot be told apart and stays unmarked.

### Watch times from the file

Kinorium writes when each episode was marked. The import sends it as `episodes[].watchedAt`, and `user_episode_progress.watched_at` gets that time instead of the import time, moved up to the air date when it is earlier and capped at now (`domain/policies/imported-watch-time.policy.ts`). Without it, imported history would all share one `watched_at` and up next would treat a show dropped years ago as watched today.

## Progress reader for other modules: `MEDIA_PROGRESS_READER`

Other modules read where a user is in a title through this port from `user-media/public`, never through the tables. The adapter is `DrizzleMediaProgressReaderAdapter`.

| Method                             | Answers                                                                                                                                                                                                                                                                                                                                                                         |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getProgress(userId, mediaItemId)` | For a show: the furthest watched regular episode by season and episode (specials, season 0, excluded) and `finished`, which is true only for `completed`. `caught_up` keeps the season and episode, because the show is still airing. For a movie: `watched`, true for `completed`. `null` when the user has neither a state nor a watched episode, or the title does not exist |
| `countTracked(userId)`             | Shows and movies the user has in watch history (`watching`, `completed`, `paused`, `caught_up`)                                                                                                                                                                                                                                                                                 |

"Furthest" means where the user is now, not how much they watched: someone who watched only S2E8 is at S2E8. A title the user only planned has a state, so `getProgress` answers with no episode (show) or `watched: false` (movie). Callers decide what to show for that.

Users of the port: reviews stores the author's progress when a review or reply is written (badge and spoiler level), and users builds the person card (`GET /users/:id/card`). Privacy is checked by the caller: the card and the review views hide progress when the profile is private or the watch history is hidden.

## Viewings: `user_viewings` and `user_viewing_episodes`

One row in `user_viewings` is one viewing of a movie or a show. It is the base for watching again, the history with real dates and the statistics. `user_media_state` stays the current state and rating, and `user_episode_progress` stays the first watch of each episode.

| Column       | Meaning                                                                                                  |
| ------------ | -------------------------------------------------------------------------------------------------------- |
| `is_rewatch` | `false` for the first viewing. There is at most one first viewing per user and title                     |
| `status`     | `finished`, or `active` and `stopped` for a rewatch of a show. At most one viewing per title is `active` |
| `watched_at` | When the viewing was finished, null until then                                                           |
| `date_known` | `false` when the date is a stand-in: an import without dates, or a title marked before viewings existed  |

`user_viewing_episodes` is the list of episodes of one rewatch, with `watched_at` once seen. `user_episode_progress.date_known` says the same about a single episode. It is `false` for episodes imported without a date from now on; the ones imported earlier cannot be told apart and stay `true`.

### When the first viewing appears

- A movie counts as watched when it is `completed` or rated. A show counts as watched when it is `completed` or `caught_up`; a rating alone is not enough. Every write of the library state (button, rating, last episode, import) records the first viewing in the same transaction, and `ON CONFLICT DO NOTHING` keeps the one that is already there
- The date is the one from the source, else the last watched regular episode of the show, else now
- A new season, a pause or a drop does not touch the first viewing of a show

### When it goes away

- A movie stops being watched: the mark is undone, or the state changes while there is no rating. All its viewings go, the repeats included
- An episode that was part of the first viewing is unmarked: its `watched_at` is at most a day later than the viewing, or one of the two dates is not known. The day is there for imports: a source often gives only the day, and an episode watched on its premiere day is stored at its air time, hours after the viewing. Unmarking a later season or a special keeps the viewing. The progress row and the viewing go in one statement (`unmarkEpisodesSql`)
- The title leaves the library. The foreign key points at `user_media_state` and cascades, so every viewing goes with the entry, whichever code deletes it

Migration `0073` gave every title that was already watched its first viewing. `0074` repeats that insert for the rows the old version wrote while `0073` was being deployed. An episode seen in a rewatch is kept when TMDB drops it from the show, the same as one in `user_episode_progress`. When a sync gives an episode another season and number, its marks go with it (`renumberStoredEpisodes` in catalog, see «Season layout» in `apps/api/src/ARCHITECTURE.md`).

### The viewings of a title

| Endpoint                                              | What it does                                                                                                                                             |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /user-media/:mediaItemId/viewings`               | The viewings of one title, newest first                                                                                                                  |
| `PUT /user-media/:mediaItemId/viewings/:viewingId`    | Without a date (movies only): watched again just now, and the movie leaves the saved lists. With a date: puts a viewing back, the lists stay as they are |
| `PATCH /user-media/:mediaItemId/viewings/:viewingId`  | Changes the date and sets `date_known`                                                                                                                   |
| `DELETE /user-media/:mediaItemId/viewings/:viewingId` | Deletes one viewing. The only viewing of a movie and the first one of a show cannot be deleted this way (409)                                            |
| `GET /me/viewings`                                    | The history, one row per viewing, with search and a type filter                                                                                          |

- The client creates the viewing id, so a double tap or a retry records one viewing. An id that belongs to another title or person is refused (409)
- The changing endpoints lock the library entry, so parallel changes of one title go one after another
- `number` is not stored. For a movie it is the place of the viewing by date, and after every change the earliest viewing becomes the first one (`is_rewatch = false`). For a show the first viewing always stays first, because its episodes live in `user_episode_progress`
- A show can be in the history while it is not `completed` or `caught_up`: its finished viewings stay there while it is being watched again
- A date can be from 1900 to now. A client clock may run up to a day ahead, and such a date becomes now (`viewing-date.policy.ts`)

### Watching a show again

| Endpoint                                                  | What it does                                                                                  |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `PUT /user-media/:mediaItemId/rewatches/:viewingId`       | Starts the show again from the first episode, or continues a stopped rewatch with the same id |
| `POST /user-media/:mediaItemId/rewatches/:viewingId/stop` | Stops it. The show is simply watched again, the episodes seen so far are kept                 |
| `DELETE /user-media/:mediaItemId/rewatches/:viewingId`    | Undoes the start: nothing remains of an active rewatch                                        |

- Only a `completed` or `caught_up` show can be started again, and only one rewatch of a show is active at a time (409)
- The start writes the regular episodes aired by then into `user_viewing_episodes`. The progress of the rewatch is counted by this list, so an episode that comes out later does not change it
- While a rewatch is active the state is `watching`. That is what puts the show into «Дивлюсь» and up next, also for old versions of the site. `rewatch` in the responses says which viewing it is
- The server decides where an episode mark goes, the client sends the same request as always. A mark of a listed episode goes to the active rewatch, any other one is a first watch in `user_episode_progress`. Imports always write the first watch
- The rewatch finishes by itself with its last episode. Then, and when it is stopped, the state goes back to `completed` or `caught_up`, or stays `watching` when a newer episode has not been seen. A show without a single episode in `user_episode_progress`, such as an imported one, always goes back to `completed`, or up next would offer its first episode (`rewatch.policy.ts`)
- Finishing also fills in the first watch of episodes that have none, for a show that was imported as watched without episodes. They get the date of the first viewing, and it counts as known only for episodes that had aired by then
- Unmarking an episode of the last finished rewatch opens it again. A stopped one stays stopped
- Setting the state by hand to `completed`, `caught_up` or `planned` stops the active rewatch. A pause or a drop keeps it
- Leaving the saved lists is logged with the `rewatch` context, which only the server sets
- `GET /me/history` stays one row per title for older clients

## Watch statistics: `GET /me/watch-stats?period=month|year|all&at=2026-12`

Hours, movies and episodes of a period, the chart, the titles behind it and what is watched again most often. There are no counters or cached totals: everything is added up from the marks on each request, so an unmarked episode or a changed date is right at once.

- `at` is `YYYY-MM` for a month and `YYYY` for a year. Without it the current period is opened, or the latest one with views while the current one is empty. `latestWatchedKey` says which one that is
- Days, months and years are counted in `tz`, the time zone of the device, the same as the history on the site. Without it that is Kyiv. The day is worked out in the API, not in SQL: browsers send old zone names such as `Europe/Kiev`, and the Postgres image on Railway doesn't have them
- First watches of episodes come from `user_episode_progress`, repeated ones from `user_viewing_episodes` of any rewatch, also a stopped one, and movies from finished `user_viewings`. The viewing row of a show adds no time of its own. Because of that, changing the date of a show's viewing changes the history, but not the hours
- The exception is a show watched without marking its episodes, as after an import of ratings: none of its regular episodes is marked at or before its first viewing. All of them that had aired by the viewing count at the time of that viewing, as if marked with one tap, or a library full of shows would say that nothing was watched. An episode marked later, such as a new one of the next season, counts by its own mark and doesn't take the others away
- An episode of unknown length takes the average of its show. Without that, and for a movie of unknown length, it is counted but adds no minutes (`totals.untimed`)
- Titles removed from the catalog are left out, specials are counted

### Which day a mark belongs to

A season marked with one tap shares one moment, and it was not watched in that moment. `placeMarks` (`domain/policies/watch-mark-placement.policy.ts`) decides:

| Marks                                                                      | Where they count                                                                                                      |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| The date is not known                                                      | All time only                                                                                                         |
| 4 or more episodes of one show at one moment, together longer than 4 hours | The month, the year and all time, but no day of the month                                                             |
| The same, but the source gave only the day (midnight UTC)                  | Their day                                                                                                             |
| A day that would be longer than 24 hours                                   | First the seasons marked at once leave it for all time only. If the rest is still longer than 24 hours, it leaves too |
| Everything else                                                            | Their day                                                                                                             |

`offChartMinutes` is the part of the total that no bucket has. A month and its bar in the year always show the same hours.

### Comparison

A finished period is compared with the whole one before it, a running one with the same days of it (`basis: same_days`). There is no comparison for all time and when nothing was watched before.

### Shape

`WatchStatsService` reads the marks through `WATCH_STATS_READER_PORT`, takes today from `CLOCK_PORT` and passes both to the pure `buildWatchStats`. `WatchStatsQuery` returns one row per title and moment for the whole history, because the default period, the arrows and the comparison all need it. Measured on a synthetic library of 15k episodes and 2k movies: about 60 ms, no new index. A month lists up to 200 titles, a year and all time the first five.

## Community ratings

`media_stats.community_average_rating` and `community_rating_count` are derived from `user_media_state.rating` by the stats module. A single rating emits `UserMediaRatingChangedEvent`; both import paths write many ratings at once and emit one `UserMediaRatingsImportedEvent` with the affected titles instead. Any new code that writes ratings in bulk has to emit it too, otherwise the averages go stale.

The recalculation writes only the rows that differ and leaves `media_stats.updated_at` alone, because the homepage refresh picks the titles with stale stats by it. The `reconcile-community-ratings` stats job does the same for every title; it is not scheduled and is meant for one-off repairs.
