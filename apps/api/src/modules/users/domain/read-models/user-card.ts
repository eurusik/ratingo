/**
 * Where the person is in one title, as shown on their card.
 */
export type UserCardProgress =
  | { kind: 'show'; season: number | null; episode: number | null; finished: boolean }
  | { kind: 'movie'; watched: boolean };

/**
 * Short card about a person, built only from data that exists today.
 * `tracked` and `progressHere` are null when the person hides their watch
 * history; `progressHere` is also null when no title was asked for or the
 * person does not track it.
 */
export interface UserCard {
  id: string;
  username: string;
  avatarUrl: string | null;
  joinedAt: Date;
  tracked: { shows: number; movies: number } | null;
  progressHere: UserCardProgress | null;
}
