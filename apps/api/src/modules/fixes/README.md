# Fixes

Our own titles, descriptions, days, pictures and trailers on top of what the sources send. An edit is a **fix**. A published fix leaves an **override**: the value the site shows until someone returns the text of the source.

What works now: an admin or a moderator edits titles and descriptions, chooses another poster or backdrop of TMDB or uploads one, sets premiere days, runtime, age rating and tagline, chooses another backdrop for phones, hides stills, adds, renames and hides trailers, sees every change and reverts it. An admin decides who the moderators are. Our texts stay on the site through every sync and follow their episode when the source renumbers it. Viewers can't send fixes yet.

## Texts of the source and ours

The site keeps reading `media_items` and `episodes` as before. Our text lies right in those columns, and the override remembers what the source says in `source_value`. So pages, search and lists need no joins, and the only danger is a write that comes from a source.

Every such write goes through `SOURCE_WRITES_PORT` (`modules/shared/contracts/source-writes.ts`, implemented by `DrizzleSourceWritesAdapter`). The writer gives its SQL as a function, the adapter owns the transaction.

`writeTitle` is for a sync of a whole title and for the stub of an import:

1. Take the lock of the title: `pg_advisory_xact_lock` on its type and TMDB id. A lock on the row is not enough, because an import may have no row yet.
2. A title without our texts and without fixes under review is written as usual. That is two short queries more than before.
3. Otherwise take our texts off: the columns get the texts of the source back, so the native write works as if we had never edited anything.
4. Run the write.
5. Find the episodes again (see «Following an episode»), take new texts of the source into `source_value`, put ours back and move fixes under review.
6. After the commit write logs and metrics. If one of our texts left a number that now belongs to another episode, its column gets the original title or nothing, and one more sync of the title is queued a minute later to fill it.

`writeEpisodeChanges` is for updates that read episodes first and later write only the rows that haven't changed (`updateEpisodeDetails`). Our text stays in the update, so the check still passes and the other fields are saved, while the text of the source goes to `source_value`.

When the source sends a new text, ours stays. `source_changed_at` is set for a moderator only when the new text is worth a look (`isNoteworthySourceChange`), such as the first Ukrainian one. An empty text never replaces what `source_value` holds.

`title-writers.spec.ts` lists every file that writes to `media_items`, `movies` or `episodes`. A new writer fails it until it is added. If the writer touches a column that a person can edit, it must use the port.

A picture is a value like a text: the path of TMDB (`/abc.jpg`) lies in `poster_path` or `backdrop_path`, and the override remembers the path of the source. Names such as `writeTitle`, `PlaceText` and `keepsOurTexts` say «text» for both.

A backfill copies untranslated titles into `episodes.original_title`. It skips episodes with our title, or our text would become an «original» and break the anchors.

## Direct edits

| Endpoint                                | What it does                                                                 |
| --------------------------------------- | ---------------------------------------------------------------------------- |
| `GET /moderation/fix-context`           | Texts, facts and pictures of a title or an episode, who wrote or chose ours  |
| `GET /moderation/titles/:id/images`     | Posters or backdrops to choose from (`kind`): uploaded ones and TMDB         |
| `POST /moderation/titles/:id/images`    | Uploads a poster or a backdrop, nothing is shown yet                         |
| `POST /moderation/direct-fixes`         | Publishes the changed fields of one form together                            |
| `GET /moderation/titles/:id/trailers`   | Trailers of a title, shown and hidden                                        |
| `POST /moderation/trailer-lookups`      | Finds a video on YouTube by its link before it is added                      |
| `POST /moderation/trailer-fixes`        | Adds, renames, hides or shows one trailer                                    |
| `GET /moderation/titles/:id/stills`     | Stills of a title, shown and hidden                                          |
| `POST /moderation/still-fixes`          | Hides one still or shows it again                                            |
| `POST /moderation/titles/:id/refresh`   | Starts taking fresh data of a title from its sources                         |
| `GET /moderation/title-refreshes/:id`   | How that refresh is going                                                    |
| `GET /moderation/revisions`             | «Зміни»: all changes, newest first, by cursor; `mediaItemId` keeps one title |
| `GET /moderation/revisions/:id`         | One change and what a revert of it would remove                              |
| `POST /moderation/revisions/:id/revert` | Returns the text from before a change                                        |

All of them are behind `ModeratorJwtGuard`, see «Who may edit».

`IFixRepository.publishDirectly` works in one transaction under the lock of the title. For each changed field it adds a fix (`direct`, already `published`), saves the override, adds a revision and writes the text to the site. `null` returns the text of the source. A field that already shows the sent text adds nothing.

The form sends back what it was opened with, so nobody overwrites what they haven't seen:

- `seen`, the text of each field. Another text on the site answers 409 `VALUE_CHANGED`, also when it was a sync that changed it
- `anchor` of the episode. When another episode has this number now, the answer is 409 `TARGET_CHANGED`
- `clientKey`, one per form. A repeated request gets the answer of the first one

If the row at this number was made for another episode and no sync has noticed yet, the old text is hidden with the reason `anchor_mismatch` and the new one gets its own row, so two episodes never share a history.

A text of the source may be longer than our limit. Such a text can be corrected as long as it doesn't grow.

After the commit the page of the title is refreshed on the storefront. The api needs `WEB_REVALIDATE_ORIGIN` and `WEB_REVALIDATE_SECRET` for that, the same as the worker. On Railway the origin may be the private address of the storefront (`http://<service>.railway.internal:<port>`), for an environment whose public site is behind a sign-in. Plain http is accepted only for such hosts and localhost. The person waits for it at most 2 seconds, and a failure is only logged as `fixes.page_refresh_failed`: the edit is saved, and the page shows it after its usual cache time.

## Refreshing a title

«Оновити дані» runs the usual sync of one title right away. Most old films and ended shows are in no schedule, so for them this is the only way to get new data.

- `POST` answers 202 with `refreshId`, and the storefront asks for the status by it: `running`, `updated`, `not_on_source` (TMDB no longer has the title, nothing was changed) or `failed`. A finished run is kept for about an hour, after that its id answers 404
- The job has its own queue, `title-refresh`, one at a time. In `ingestion` it would wait for a batch of tracked shows, up to five minutes
- Two people who refresh one title share one run and one id (BullMQ `deduplication`). The next refresh after it has finished is a new run
- There are no retries: the person sees the failure and presses again
- Our texts, pictures and trailers stay, because the sync writes through `SOURCE_WRITES_PORT`. With `FIXES_APPLY_ENABLED=false` nothing protects them, so the job fails before it touches the title
- A refresh never leaves a show with fewer aired episodes, see «Fewer episodes than stored» in the catalog README
- It adds nothing to «Зміни». The log line `fixes.title_refresh.requested` says who asked, `ingestion.title_refresh.finished` and `ingestion.title_refresh.failed` say how it ended

## Choosing a picture

`TitleImagesService` asks TMDB for the pictures of the title each time, nothing is cached. `arrangeImages` puts the posters in the site language first, then in the original one, without words and the rest; backdrops without words go first, because the title is written over them. Better rated go first, at most 60 of a language and 240 in all. Languages that the active catalog policy blocks (`CATALOG_LANGUAGES_PORT`) are not offered. When TMDB doesn't answer, the list is empty and `hasTmdbFailed` is true (`fixes.title_images_failed` in the log), so the form still opens.

A chosen path is checked before it is published:

- it must be a picture of this title and of this kind, or the answer is 400 `INVALID_FIX_VALUE` with `image_unknown`. A picture chosen here before is known from `catalog_images` and needs no request to TMDB. Neither does the one that the title shows now: phones may keep it when the shared backdrop changes, even if TMDB has lost it
- its language must not be blocked now, or the problem is `language_blocked`
- when TMDB doesn't answer, nothing is saved and the answer is 502 `TMDB_API_ERROR`

`null` returns the picture of the source, and needs no check.

`catalog_images` keeps the language and size of every published picture, so the journal can name the language of a picture that TMDB has deleted since. The TMDB picture that a published one replaces is kept there too. Its language comes from the same list of TMDB, or from one more request that the person waits for at most 2 seconds. A failure is only logged as `fixes.replaced_images_failed`: the edit is saved, and the language of the old picture is `null` in the journal. In the journal a picture is in `pictureBefore` and `pictureAfter`, and both texts are `null`.

### A backdrop for phones

`media.mobileBackdropPath` is one more picture of the kind «backdrop». It lies in `media_items.mobile_backdrop_path`, and no source ever fills it, so `null` means that phones show the same backdrop as everyone. It is checked, kept in `catalog_images` and protected from the cleanup of uploads like the other two. `GET titles/:id/images` names it in `currentMobile`.

## Days, runtime, age rating and tagline

The tagline is a text. The rest are **facts**: `FACT_FIELDS` holds their checks, and `fix-context` gives them in `facts`, apart from `texts`, because a form draws them with other controls. Each one is a text on the way in and out: a day is `2026-03-20`, minutes are `166`, an age is `16+`.

- `media.releaseDate` also takes a year alone (`1994`) for a past year, when nobody knows the day. It is saved as 1 January with `release_date_year_only`, and the site shows only the year
- a day must exist and lie between 1888 and ten years from now
- runtime is 1–999 minutes. A source that says 0 doesn't know the runtime, so it reads as empty
- an age is one of `AGE_RATINGS`. It has no source, so `null` simply removes it. `usCertification` in `fix-context` is only a hint for the person
- theatrical and digital days and runtime lie in `movies`, so a show has no such fields in `facts`, and an edit of them answers 400 with `wrong_place`

`catalog-texts.store.ts` reads and writes facts as texts next to the other columns, so a sync, the nightly check and a revert treat them like a title. Jobs that need the day read our value.

## Stills

The stills of a title are a stored document (`entity-docs`), written by a sync (see Stills in the catalog README, also for the promo art that is left out before a moderator sees the list). `arrangeStills` leaves the current backdrops of the page out of `shown`, as the site does, so both count the same stills. A moderator can only hide one. The override is about one still: `field = 'media.stills'`, `item_key = 'tmdb:<path>'` and the value `hidden`.

`media_items.hidden_stills` keeps the hidden paths, `NULL` when there are none, so the public endpoint leaves them out without a join. It is always computed from the overrides. A sync never touches it, and the nightly check repairs it when it differs.

A still can be hidden only while the document has it, or the answer is 400 with `still_unknown`. One that TMDB has dropped is not listed, and its override waits in case it comes back. `expectedHeadSeq` protects one still as it does a trailer. In the journal a still is in `still` with `kind` `hidden` or `returned`, and both texts are `null`.

## Trailers

A title has a list of trailers in `media_items.videos`, and TMDB may send another list at any time. So an override is about one video, not about the list: `field = 'media.videos'`, `item_key = 'youtube:<id>'`, and the value is a JSON text with the name, the language, `isAdded` and `isHidden` (`encodeTrailer`, always in one order, so equal trailers are equal texts). Two people can edit two trailers of one title without a conflict.

`media_items.source_videos` keeps the list of the source. It is `NULL` until someone edits a trailer of the title, and `videos` stays exactly what the source sent. After that `videos` is always computed by `materializeTrailers`:

- a trailer with our edit gets our name and language or is not shown, an added one joins the list
- the site language goes first, then the original one, then the rest. Within a language the order of the source stays, added ones go last
- at most 6 (`MAX_SHOWN_TRAILERS`). When the source sends too many, its own go away first, never an added one
- an edit of a trailer that the source has dropped does nothing until the source has it again. An added one stays

A sync works on the list of the source: `takeOffOurTrailers` puts `source_videos` back before the write, `putBackOurTrailers` saves what the write left as the new `source_videos` and computes `videos` again. Trailer overrides never go through the code for texts (`loadOverrides` leaves them out, `loadTrailerOverrides` reads only them).

When something writes `videos` past the port, nobody can tell which part of the list is new. The nightly check puts back the list computed from the last known `source_videos` and queues a sync of the title for a fresh one.

A new video is found by its link. `parseYoutubeLink` takes only the id from it, and the server asks YouTube by that id (`VIDEO_LOOKUP_PORT`, oEmbed, no key), so an address from a person is never opened. The answers 400, 401, 403 and 404 mean that the video can't be shown on our site: `INVALID_FIX_VALUE` with `video_unavailable`. Anything else is 502 `EXTERNAL_API_ERROR` and `fixes.video_lookup_failed` in the log. A video is checked once more when it is added. The link of a video that the title already has answers with its status, and YouTube isn't asked. `YOUTUBE_URL` points the server at another address for local checks.

`expectedHeadSeq` protects one trailer: 0 for one without a history, else `headSeq` from the list or the lookup. A newer change answers 409 `HISTORY_CHANGED`. A change that would make 7 trailers is refused with `trailer_limit`. A revert that would do that answers 409 `CANNOT_REVERT` with the same problem in `details`.

In the journal a trailer is in `trailer`, and both texts are `null`. `kind` says what happened: `added`, `edited`, `hidden`, `shown` or `returned`.

## Who may edit

An admin has `users.role = 'admin'`, which only the database can give. A moderator has a row in `moderation_roles`, given by an admin in «Команда».

| Endpoint                                     | Who   | What it does                                                   |
| -------------------------------------------- | ----- | -------------------------------------------------------------- |
| `GET /moderation/team`                       | team  | Admins and moderators with the number of changes each one made |
| `GET /moderation/team/candidates?name=`      | admin | Finds people by a part of the name, 10 at most, without email  |
| `GET /moderation/team/history`               | admin | The last 30 grants and removals                                |
| `POST /moderation/team/moderators`           | admin | Gives the role by user id and answers with the team            |
| `DELETE /moderation/team/moderators/:userId` | admin | Takes the role back. A second call changes nothing             |
| `POST /moderation/welcome/seen`              | team  | Hides the welcome of a new moderator and the news for good     |

- `ModerationRolesPort.findRole` (`modules/shared/moderation-roles`) is the only place that decides who a person is. It reads both tables on every request, so a role works and stops working without a new sign-in. The role in the access token is not used here: it lives up to a day, and an admin who was removed could hand out access with it
- `ModeratorJwtGuard` lets the team in, `TeamManagerJwtGuard` only admins
- A person whose role is not enough gets 403 `MODERATION_ACCESS_REQUIRED`. The storefront then asks `GET /auth/me` again, keeps a text that was being written and turns publishing off
- `moderation.role` in `auth/me` only decides what the site shows. It never replaces the guard
- `moderation.welcome` in `auth/me` is filled for a moderator who has not seen the welcome yet and names the admin who gave the role. `moderation_roles.welcome_seen_at` keeps that it was seen, so it doesn't return on another device. A new grant brings it back. An admin is never greeted
- `moderation.hasNews` tells a moderator who has seen the welcome before `MODERATION_NEWS_SINCE` that the section can do more now. The same request marks it seen. The welcome already names everything, so a new moderator never gets both. For the next batch move the date and change the texts in `moderatorWelcome.news` of the storefront
- The role is given by user id, never by name, so it can't go to a namesake. The search compares names in any letter case, and `_` and `%` in it are plain characters. The exact name comes first, then names that start with the text
- `moderation_roles` keeps who gives access now, `moderation_role_events` keeps every grant and removal. Both are written in one transaction, so a repeated request leaves no second event. An event outlives the accounts and then has no names
- A new moderator gets a notification with the trigger `moderation` and `moderationEvent: appointed` through `ModerationNotifier` (`user-actions`). It is sent after the role is saved: if it fails, the role stays and `moderation.appointment_notice_failed` is logged
- Changes of a person who lost the role stay on the site and in «Зміни»

## Reverting

A revert returns the text that was on the site before a change. Newer changes of the same text go away with it, because they were made on top of it. If there was no text of ours before, the text of the source comes back as the source has it now.

The log is never rewritten. A revert is one more revision with `restores_before_seq`, and `planRewind` replays the log to find which changes are in effect. So a revert can be reverted too, and the changes it removed come back. `superseded_by_seq` marks what is not in effect now, for the list and its filter.

Fixes follow their changes: a removed one becomes `reverted`, a returned one `published` again. Removing a text of another person needs a reason, an own direct edit doesn't.

`expectedHeadSeq` is the number of the latest change the moderator saw. When there is a newer one, the answer is 409 `HISTORY_CHANGED`. Moves of episodes made by a sync and archived rows can't be reverted.

## When something writes past the port

The job `check-overrides-drift` (every day at 02:40 UTC, `OverrideDriftService`) compares our texts with the columns, puts ours back and takes what it found as the new text of the source. A text whose episode can't be confirmed is left for the next sync. The same comparison runs in step 3 of every sync.

`FIXES_APPLY_ENABLED=false` on the api and the worker switches the protection off: sources write over our texts, overrides stay in the database. After it is on again, the nightly check or the next sync returns ours. If a source renumbered episodes meanwhile, their anchors decide.

| Signal                                           | Meaning                                                                                |
| ------------------------------------------------ | -------------------------------------------------------------------------------------- |
| `app.overrides.active`, `app.overrides.detached` | How many of our texts are shown and hidden (worker only)                               |
| `app.overrides.drift`                            | Our texts found overwritten and put back. Should stay at 0                             |
| `overrides.drift_checked`                        | One line for a nightly run: `warn` when it healed something, `error` on failure        |
| `overrides.drift_healed`                         | A sync found our texts overwritten (`warn`), or one title of the nightly run (`debug`) |
| `overrides.source_changed`                       | The source has a new text that a moderator should see                                  |
| `overrides.relocated`, `overrides.detached`      | Our texts moved to another number or hidden by a sync                                  |
| `overrides.published`, `overrides.reverted`      | A person published a text or reverted a change                                         |
| `fixes.page_refresh_failed`                      | An edit is saved, but the storefront did not refresh the page (`warn`)                 |
| `fixes.video_lookup_failed`                      | YouTube did not answer about a video, so it could not be added (`warn`)                |
| `images.processor_unavailable`                   | `sharp` did not load, so uploading is off (`error`)                                    |
| `images.upload_refused`, `images.unreadable`     | A file was not taken, with the problem (`warn`)                                        |
| `images.put_failed`, `images.read_failed`        | The store did not answer, the person gets 502 (`error`)                                |
| `images.cleaned`                                 | One line for a nightly run: `error` when some pictures could not be deleted            |

## Fields

`domain/policies/fix-field.registry.ts` is the only list of editable fields. A new text field is one more entry in `TEXT_FIELDS`, plus its column in `catalog-texts.store.ts` when it belongs to a title. Pictures are in `PICTURE_FIELDS`, facts in `FACT_FIELDS`, a trailer and a still have their own entries. The entry also lists the reasons a moderator may give for a revert.

| Field                         | Value                | Can return to the source            |
| ----------------------------- | -------------------- | ----------------------------------- |
| `media.title`                 | 1–150, one line      | no, a media item always has a title |
| `media.originalTitle`         | 1–150, one line      | yes                                 |
| `media.englishTitle`          | 1–150, one line      | yes                                 |
| `media.overview`              | 1–600                | yes                                 |
| `media.tagline`               | 1–150, one line      | yes                                 |
| `media.releaseDate`           | day or a past year   | yes                                 |
| `media.theatricalReleaseDate` | day, movies only     | yes                                 |
| `media.digitalReleaseDate`    | day, movies only     | yes                                 |
| `media.runtime`               | 1–999, movies only   | yes                                 |
| `media.ageRating`             | one of `AGE_RATINGS` | yes, to nothing                     |
| `episode.title`               | 1–150, one line      | yes                                 |
| `episode.overview`            | 1–300                | yes                                 |
| `media.posterPath`            | TMDB or `/own/`      | yes                                 |
| `media.backdropPath`          | TMDB or `/own/`      | yes                                 |
| `media.mobileBackdropPath`    | TMDB or `/own/`      | yes, to nothing                     |
| `media.videos`                | name 1–150           | yes, one trailer at a time          |
| `media.stills`                | `hidden`             | yes, one still at a time            |

A new original or English title in the source never asks a moderator to look: only a new Ukrainian text is worth it, and these two are not expected in Ukrainian. A new picture doesn't ask either: TMDB changes its main picture often.

Search on other services needs the original title that the source gave, not ours. `SourceValuesService.findOriginalTitles` returns it for titles where ours is shown, and the TVMaze jobs try it first.

`acceptFixValue` cleans a value and throws `InvalidFixValueError` with a reason when it can't be used. `null` means «return to the source». Length is counted after cleaning, in characters, so a simple emoji counts as one and a composed one (👩‍🚀) by its parts. A value of only invisible characters is empty. Overviews don't take links, emails or phone numbers. Titles do, because some episodes are really called that. Russian-only letters are a warning, not a refusal, and not even a warning in an original or English title.

## States of a fix

`pending` → `published`, `rejected`, `already_fixed`, `withdrawn` or `closed`. A moderator's own edit starts as `published`. `nextFixState` holds every allowed step and throws `FixTransitionError` for the rest:

- nobody approves their own fix
- rejecting and reverting need a reason, and the reason «other» needs words. Moderators revert their own direct edit without one
- for 10 minutes the moderator who published someone's fix can recall it quietly, while it is the latest change. The fix goes back to `pending`, or to `closed` when its author has already sent a newer one
- reverting a revert publishes the fixes it had removed
- a granted appeal publishes a rejected or reverted fix. `canAnswerAppeal` never lets people answer their own appeal, and keeps the one who decided away from it while someone else can answer

## Which episode is it

Sources renumber episodes and our episode rows are deleted and created again, so neither the row id nor the number says that this is the same episode. Every override and open fix of an episode carries an **anchor**: its original title, whether that title was unique, its air day and season size. After a full write of a show `checkAnchor` compares the anchor with the episodes the source sent. The first rule that fits wins:

| #   | When                                                                                                                                | Verdict                        |
| --- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| 1   | The address has no episode                                                                                                          | `gone`                         |
| 2   | The anchor title was unique, one episode of the show has it now, and it is this one                                                 | `match`                        |
| 3   | The anchor title was unique, one episode has it now, and it is another one                                                          | `mismatch`                     |
| 4   | This episode lost the anchor title, and as many episodes have it as before the write                                                | `mismatch`, ours moved         |
| 5   | This episode lost the anchor title and has a new one that no other number had before the write, and only it aired on the anchor day | `match`, the source renamed it |
| 6   | This episode lost the anchor title and has another title that is the only one in the show                                           | `mismatch`                     |
| 7   | This episode has a title that only other numbers had before the write                                                               | `mismatch`                     |
| 8   | Titles can't be trusted, only this episode aired on the anchor day                                                                  | `match`                        |
| 9   | Titles can't be trusted, only another episode aired on the anchor day                                                               | `suspect`                      |
| 10  | Titles can't be trusted, the season has the same size                                                                               | `weak_match`                   |
| 11  | Anything else                                                                                                                       | `suspect`                      |

A title can be trusted when it is not a placeholder such as «Episode 4» and one episode of the show has it. The anchor remembers in `titleIsUnique` whether that was so. A title that several episodes shared («Part 1») never says where ours went: when ours is deleted, the last one left is its namesake. The episodes to compare come from `listEpisodesAfterWrite` with titles as the source sent them: database columns keep the old title when the source sends none, and rows that only a user's mark keeps alive look like real episodes. When the source sends a day, the day of the stored row is used, because the upsert may keep an exact air time that falls on the neighbour day.

`match` refreshes the anchor. `weak_match` doesn't, so small changes can't add up to another episode.

Known limits, where nothing in the data of the source gives the change away and our text stays on the wrong episode:

- a source swaps two episodes that both have no real titles and share one air day
- a source adds or deletes an episode, keeps air days on numbers, and an episode without a real title takes its number
- a source puts another real episode on the same number and day. This looks exactly like a renamed episode

The rules were run on the episode lists of 256 shows from TVMaze, 40 of them with a real second order. A text stayed on a wrong episode only when days stayed on numbers: 22 times in Top Gear, whose episodes are called «Episode 2», and once in Survivor. Added and deleted episodes were simulated.

## Following an episode

Only the anchor title can say where an episode went. `planOverrideRelocation` decides for all overrides of a show at once, so a shifted chain and a swap both work:

- one value goes to a place where no other value stays or goes: `relocate`, or `reattach` when it was detached. A value on the site goes before a detached one that wants the same place
- otherwise the value is hidden and kept: `detach` with a reason
- a row without our value (`released`) follows its episode, and is archived when a value needs its place or its episode is lost

`leavesStaleText` marks an address that now belongs to another episode, where the column may still hold the text of the previous one.

`planOpenFixRelocation` does the same for fixes under review. A fix is not moved onto another open fix of the same author and field. It is flagged `target_changed` instead, or `target_gone` when its episode can't be found. A later `keep` or `retarget` decision clears the flag.

Moves of one plan depend on each other. They are written together, through temporary keys, or a unique index fails in the middle of a chain. A moved fix also gets a new `client_key`, because one request may hold fixes of both episodes that change places.

## Pictures of our own

A path in `poster_path` and `backdrop_path` is either a path of TMDB (`/abc.jpg`) or a picture that a moderator uploaded (`/own/p<32 hex>.jpg` for a poster, `/own/b<32 hex>.jpg` for a backdrop).

- `ImageMapper` builds addresses from `OWN_IMAGE_BASE_URL`. Without it they are relative (`/api/media-images/...`), which works where the site forwards `/api` to this API, as in the self-host image. On Railway it is the full address, because the admin site and push messages read it too. The API and the worker need the same value
- the storefront and `web-client` build an address from a raw path on the API address they already use
- `GET /media-images/:size/:file` is open to everyone, has a limit of its own and answers with a file that never changes. Sizes are named as in TMDB, so `srcSet` works the same way. Backdrops uploaded before `w1920` was added don't have that file, so `original` is sent in its place. A missing file may be remembered for a minute, a broken store (502) is never remembered
- `createImageStore` picks the store: a folder (`MEDIA_UPLOADS_DIR`), else the S3 bucket that avatars use, under `media-images/`, else none

Once a picture like this is published, a version of the API or the site without this code shows it broken.

### Uploading

`POST /moderation/titles/:id/images?kind=` takes one file up to 10 MB in a multipart body and answers with a path. The kind is in the address, because a field of the form may come after the file. The picture appears on the site only when the path is published through `direct-fixes`.

1. The first bytes say what the file is. JPEG, PNG and WebP are taken. HEIC, AVIF, GIF, TIFF and anything animated get `unsupported_format`, the rest `not_image`. The name and the type that the browser sends are not used.
2. `decideImageShape` wants at least 500×750 for a poster and 1280×720 for a backdrop (`too_small`). Up to 10% off the shape is cut from the edges, and `wasCropped` says so when more than 1% went. Anything further off is `wrong_shape`.
3. The row in `catalog_images` comes first, found by the hash of the file. The same file for the same title gives the same path, also when two people send it at once.
4. `SharpImageProcessorAdapter` turns the picture upright, puts black under transparent parts, drops all metadata, a place of shooting too, and makes the sizes of TMDB as JPEG. The original is never stored.
5. After all sizes are stored the row gets `ready_at`. A row without it can't be published and is finished by the next try. The files are stored on every upload, so sending the same file again repairs a picture whose files are gone, as after a restore of the database alone.

At most 2 uploads run at once in a process, the next one gets 429, because one picture may take 150 MB of memory. A person may send 10 a minute.

`sharp` is loaded when the API starts, not on import. If it can't run on this machine, or no store is set, the API works as before: `canUpload` is false and the upload answers 422 `FEATURE_DISABLED`.

A person names the language of an uploaded picture when publishing it (`language` in `direct-fixes`, `language_required` without it). Publishing the shown picture again with another language only changes the language: no revision, `images.language_changed` in the log.

### Cleaning up

`clean-unused-images` (every day at 03:10 UTC, `UnusedImagesService`, at most 200 a run) deletes uploaded pictures that nobody published within a day of the last upload. Under the lock of the title it marks the row with `removing_at`, only when no title, override or revision has the path, then deletes the files, then the row. A marked picture can't be published any more, and the same file uploaded again gets a new row. What a run didn't finish the next one does. A published picture is never deleted, because the journal can bring it back.

The worker needs the same store as the API. Without one it logs `images.cleanup_skipped`.

## Tables

Schema: `src/database/schema/fixes.ts`. The code uses the first four for now.

- `catalog_overrides`: one lasting row per field of a title or an episode. It is never deleted, because the history points to it. `active` and `released` rows hold a place, so a unique index allows one of them per `target_key`, `field` and `item_key`. `detached` and `archived` rows hold no place and may lie beside them
- `catalog_revisions`: append-only log, numbered from 1 inside each override. The address in it is a snapshot for display, so look history up by `override_id`, never by address
- `catalog_fixes`: what a person sent. `client_key` makes a repeated request harmless, and a person has one open fix per field
- `catalog_images`: pictures that were chosen or uploaded, one row per title, kind and path. `content_hash`, `ready_at`, `touched_at` and `removing_at` are for uploaded files
- `moderation_cases`, `moderation_appeals`, `catalog_reports`, `moderation_roles`: the queue, disagreements, free-form reports and granted roles

Rules held by the database, not only by code:

- `catalog_overrides_value_check`: a `set` row has text exactly when it is `active` or `detached`. A clear moves the row to `released`, so an empty text can never be shown
- `*_target_check`: a title has no season and episode number, an episode has both
- `users` columns are `ON DELETE SET NULL`: when an account goes, the text and its history stay without the person

Texts are stored in `jsonb` through `jsonbText`. The stock `jsonb()` column of Drizzle parses a string twice with `postgres.js`, so the title «1917» comes back as a number and «null» as nothing.

`state`, `review_mode` and `moderation_roles.role` accept a few values the domain doesn't use yet (`draft`, `post`, `editor`). They are there so that later releases don't have to rewrite the constraints.

The AI role `ai_explorer` can't read proposed texts, evidence, notes, reports or appeals. It can read published texts and labels.

A notification with the trigger `moderation` may have no title. The index against repeats includes the title and treats an empty one as different each time, so a sender without a title needs its own protection.
