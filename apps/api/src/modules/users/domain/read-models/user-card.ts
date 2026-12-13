export type UserCardProgress =
  | { kind: 'show'; season: number | null; episode: number | null; finished: boolean }
  | { kind: 'movie'; watched: boolean };

export interface UserCard {
  id: string;
  username: string;
  avatarUrl: string | null;
  joinedAt: Date;
  tracked: { shows: number; movies: number } | null;
  progressHere: UserCardProgress | null;
}
