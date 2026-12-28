# Fixes

Our own titles and descriptions on top of what the sources send. An edit is a **fix**. A published fix leaves an **override**: the value the site shows until someone returns the text of the source.

What works now: our texts can be stored, stay on the site through every sync, and follow their episode when the source renumbers it. There are no endpoints yet, so nothing on the site creates an override.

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

`title-writers.spec.ts` lists every file that writes to `media_items` or `episodes`. A new writer fails it until it is added. If the writer touches titles or overviews, it must use the port.

A backfill copies untranslated titles into `episodes.original_title`. It skips episodes with our title, or our text would become an «original» and break the anchors.

## Publishing

`OverridePublishingService.publish` checks the value, then `IOverrideRepository.publish` does the rest in one transaction under the same lock: it saves the override, adds a revision and writes the text to the site. `null` returns the text of the source. Publishing what is already there does nothing.

If the row at this number was made for another episode and no sync has noticed yet, the old text is hidden with the reason `anchor_mismatch` and the new one gets its own row, so two episodes never share a history.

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
| `overrides.published`                            | A text was published or returned to the source                                         |

## Fields

`domain/policies/fix-field.registry.ts` is the only list of editable fields. A new text field is one more entry there.

| Field              | Length          | Can return to the source            |
| ------------------ | --------------- | ----------------------------------- |
| `media.title`      | 1–150, one line | no, a media item always has a title |
| `media.overview`   | 1–600           | yes                                 |
| `episode.title`    | 1–150, one line | yes                                 |
| `episode.overview` | 1–300           | yes                                 |

`acceptFixValue` cleans a value and throws `InvalidFixValueError` with a reason when it can't be used. `null` means «return to the source». Length is counted after cleaning, in characters, so an emoji counts as one. A value of only invisible characters is empty. Overviews don't take links, emails or phone numbers. Titles do, because some episodes are really called that. Russian-only letters are a warning, not a refusal.

## States of a fix

`pending` → `published`, `rejected`, `already_fixed`, `withdrawn` or `closed`. A moderator's own edit starts as `published`. `nextFixState` holds every allowed step and throws `FixTransitionError` for the rest:

- nobody approves their own fix
- rejecting and reverting need a reason, and the reason «other» needs words. Moderators revert their own direct edit without one
- for 10 minutes the moderator who published someone's fix can recall it quietly, while it is the latest change. The fix goes back to `pending`, or to `closed` when its author has already sent a newer one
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

## Tables

Schema: `src/database/schema/fixes.ts`. The code uses the first three for now.

- `catalog_overrides`: one lasting row per field of a title or an episode. It is never deleted, because the history points to it. `active` and `released` rows hold a place, so a unique index allows one of them per `target_key`, `field` and `item_key`. `detached` and `archived` rows hold no place and may lie beside them
- `catalog_revisions`: append-only log, numbered from 1 inside each override. The address in it is a snapshot for display, so look history up by `override_id`, never by address
- `catalog_fixes`: what a person sent. `client_key` makes a repeated request harmless, and a person has one open fix per field
- `moderation_cases`, `moderation_appeals`, `catalog_reports`, `moderation_roles`: the queue, disagreements, free-form reports and granted roles

Rules held by the database, not only by code:

- `catalog_overrides_value_check`: a `set` row has text exactly when it is `active` or `detached`. A clear moves the row to `released`, so an empty text can never be shown
- `*_target_check`: a title has no season and episode number, an episode has both
- `users` columns are `ON DELETE SET NULL`: when an account goes, the text and its history stay without the person

Texts are stored in `jsonb` through `jsonbText`. The stock `jsonb()` column of Drizzle parses a string twice with `postgres.js`, so the title «1917» comes back as a number and «null» as nothing.

`state`, `review_mode` and `moderation_roles.role` accept a few values the domain doesn't use yet (`draft`, `post`, `editor`). They are there so that later releases don't have to rewrite the constraints.

The AI role `ai_explorer` can't read proposed texts, evidence, notes, reports or appeals. It can read published texts and labels.

A notification with the trigger `moderation` may have no title. The index against repeats includes the title and treats an empty one as different each time, so a sender without a title needs its own protection.
