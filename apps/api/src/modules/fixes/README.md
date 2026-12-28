# Fixes

Our own titles and descriptions on top of what the sources send. An edit is a **fix**. A published fix leaves an **override**: the value the site shows until someone returns the text of the source.

The module has only its domain for now: pure functions without Nest, Drizzle or a clock. Tables, sync protection and endpoints come in later changes and call these functions.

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

A title can be trusted when it is not a placeholder such as «Episode 4» and one episode of the show has it. The anchor remembers in `titleIsUnique` whether that was so. A title that several episodes shared («Part 1») never says where ours went: when ours is deleted, the last one left is its namesake. The episodes to compare come from `listEpisodesAfterWrite` with titles and days as the source sent them. Database columns keep the old title when the source sends none, and rows that only a user's mark keeps alive look like real episodes, so neither can be used.

`match` refreshes the anchor. `weak_match` doesn't, so small changes can't add up to another episode.

Known limits, where nothing in the data of the source gives the change away and our text stays on the wrong episode:

- a source swaps two episodes that both have no real titles and share one air day
- a source deletes an episode, keeps air days on numbers, and an episode without a real title takes its number

## Following an episode

Only the anchor title can say where an episode went. `planOverrideRelocation` decides for all overrides of a show at once, so a shifted chain and a swap both work:

- one value goes to a place where no other value stays or goes: `relocate`, or `reattach` when it was detached. A value on the site goes before a detached one that wants the same place
- otherwise the value is hidden and kept: `detach` with a reason
- a row without our value (`released`) follows its episode, and is archived when a value needs its place or its episode is lost

`leavesStaleText` marks an address that now belongs to another episode, where the column may still hold the text of the previous one.

`planOpenFixRelocation` does the same for fixes under review. A fix is not moved onto another open fix of the same author and field. It is flagged `target_changed` instead, or `target_gone` when its episode can't be found. A later `keep` or `retarget` decision clears the flag.

Moves of one plan depend on each other. They must be written together, through temporary keys, or a unique index fails in the middle of a chain.

## Background updates of episodes

`updateEpisodeDetails` reads episodes first and writes only the rows that haven't changed since. `divertOverridden` keeps our text in such an update and hands over the text of the source separately, so the check still passes and the other fields are saved.

## Tables

Schema: `src/database/schema/fixes.ts`. No code reads or writes these tables yet.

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
