# Reviews module

Reviews of movies and shows (up to 1000 characters, with a rating) and threaded replies to them (also up to 1000 characters). In the storefront they are «коментарі». The design is the canvas «Оцінка відповідей на коментар» (discussion #631).

## What the viewer gets

1. Six reactions on reviews and replies: heart, laugh, wow, sad, fire, think. A person can leave several kinds, one of each. Nobody reacts to their own review or reply.
2. "Who reacted": per review or reply, newest first, filtered by kind. People with private profiles are counted, never listed.
3. Threads: root replies and one level of answers; an answer to an answer keeps the root as parent and names the person with `replyToUsername`. Root replies sort by oldest or by people reacted; answers stay oldest first under their root.
4. A progress badge and spoiler level: every review and reply stores where its author was in the title when they wrote it.
5. Reply notifications to the review author and to the person answered, and reaction notifications to the author of the review or reply (see «Reply notifications» and «Reaction notifications» in `apps/api/src/ARCHITECTURE.md`), with a per-thread mute.

## Data model

| Table                    | Purpose                                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `reviews`                | One live review per person and title; `reactors_count`, `author_season`, `author_episode`, `author_finished` |
| `review_replies`         | Replies; `has_spoiler`, `reactors_count`, the same author progress columns                                   |
| `review_reactions`       | (review, user, reaction), primary key over all three                                                         |
| `review_reply_reactions` | (reply, user, reaction), primary key over all three                                                          |
| `review_thread_mutes`    | (user, review): the person gets no notifications from this thread                                            |
| `review_reports`         | Moderation reports                                                                                           |
| `review_votes`           | Legacy like/dislike votes, kept only until the storefront stops calling `/vote`; see «Legacy votes»          |

`reactors_count` is the number of distinct people who reacted. It is recounted in the same transaction that adds or removes a reaction, with the target row locked (`FOR UPDATE`), and it is what lists and sorting read.

## Rules

- **Author progress** is a snapshot, read from user-media (`MEDIA_PROGRESS_READER`) when a review or reply is written: the furthest watched regular episode of a show (specials excluded), `finished` for a completed show or a watched movie. Caught up on an airing show keeps season and episode. A new review reads it again after the rating sync, so a first review of an untracked movie still counts as watched. Editing keeps the snapshot; turning the spoiler flag on takes a new one.
- **Visibility**: the progress is shown only when the author's profile is public and their watch history is visible (a NULL setting counts as private). Otherwise `authorProgress` is null.
- **Spoiler level** of a text with `hasSpoiler`: `episode` (blurred until the viewer reaches that episode), `finished` (until the viewer finishes the title) or `unknown` (the author's progress is unknown or hidden, blurred for everyone).
- **Private authors** come back from the domain as `anonymous` with no name or avatar; the presentation mapper writes «Анонім».
- **Deleted replies** stay hidden, except a deleted reply that still has a live reply under it: the list returns it as a tombstone (`isDeleted: true`, same id, parent and time) with no content, author, reactions or progress, ranked as unreacted, so its branch keeps a place. It goes away once its last live reply is deleted. Reacting or replying to it answers 404, and `repliesCount` counts live replies only.
- **Personal fields** (`myReactions`, `threadMuted`) are filled only when a token is present; the cached SSR page is for guests and signed-in viewers refetch on the client.

## Endpoints

| Method      | Path                                                                      | Notes                                                                                          |
| ----------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| GET         | `/reviews/media/:mediaItemId`                                             | `sort=newest\|oldest\|most_liked\|most_reacted`; most_* order by `reactors_count`, then newest |
| GET         | `/reviews/:reviewId`                                                      |                                                                                                |
| GET         | `/reviews/:reviewId/replies`                                              | `sort=oldest\|most_reacted`; one flat array, roots in order, each followed by its answers      |
| GET         | `/reviews/:reviewId/reactions`, `/reviews/replies/:replyId/reactions`     | `reaction=`, `cursor=` (opaque), `limit≤50`                                                    |
| PUT/DELETE  | `/me/reviews/:reviewId/reaction`, `/me/reviews/replies/:replyId/reaction` | Idempotent; DELETE takes `?reaction=`; own `strict` throttle, 60 per minute                    |
| PUT/DELETE  | `/me/reviews/:reviewId/mute`                                              | Idempotent; answers `{threadMuted}`                                                            |
| POST/DELETE | `/me/reviews/:reviewId/vote`                                              | Deprecated, see below                                                                          |

The short card about a person (`GET /users/:id/card?mediaItemId=`) lives in the users module.

## Legacy votes

The storefront uses reactions; `/vote` stays one more release for open tabs, cached pages and installed apps with the old bundle. A like adds a heart, unvote removes it, a dislike changes nothing and answers `unchanged`. `likesCount`, `dislikesCount` and `currentUserVote` are derived from hearts by `legacyVoteOf`. Migration 0067 copied `review_votes` to `ops_backup.review_votes_20261213`, turned likes into hearts and deleted dislikes. The next release removes the vote routes and fields; its cleanup migration first repeats the like-to-heart insert and recount (likes written by old instances during the deploy) and then drops `review_votes`, `likes_count`, `dislikes_count` and the vote enum.

## Where the code is

- Domain: `domain/constants`, `domain/entities` (reactions, author progress and spoiler level), `domain/read-models/review-view.ts` (anonymous author, hidden rating and progress), `domain/policies/reply-order.policy.ts`, ports `REVIEW_REACTION_REPOSITORY`, `REVIEW_THREAD_MUTE_REPOSITORY`, `DISCUSSION_NOTIFIER_PORT`
- Application: `ReviewReactionsService`, `ReviewViewsService` (views with the viewer's reactions and mutes), `ReviewThreadMutesService`, `ReviewRepliesService` (orders threads, saves the snapshot, asks for reply notifications), `ReviewVotesService` (legacy adapter)
- Infrastructure: `DrizzleReviewReactionRepository` with `ReviewReactorsQuery`, `DrizzleReviewThreadMuteRepository`, `BullMqDiscussionNotifierAdapter`
- Checks: unit specs next to the code, `test/reviews/reactions.e2e-spec.ts`, and `npm run test:db` (`test/reviews/*.db.spec.ts`) on a migrated Postgres
