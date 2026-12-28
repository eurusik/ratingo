/**
 * Aggregated counts of a user's lists that feed tab badges on the client.
 *
 * A paused-with-progress item is counted only in `paused`, never in
 * `watching`. The one overlap: a show that is being watched again is in
 * `watching` and still in `completed`.
 */
export interface UserListCounts {
  watching: number;
  paused: number;
  dropped: number;
  completed: number;
  caughtUp: number;
  forLater: number;
  considering: number;
}
