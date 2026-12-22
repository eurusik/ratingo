import type { PushCandidate, PushReply, PushTitle } from './push-candidate.entity';

export const PUSH_BANNER = {
  REPLY: 'reply',
  THREAD: 'thread',
  THREADS: 'threads',
  RELEASE: 'release',
  RELEASES: 'releases',
} as const;

export const PUSH_RELEASE = {
  SEASON: 'season',
  SEASON_UNKNOWN: 'season_unknown',
  EPISODE: 'episode',
  EPISODES: 'episodes',
  EPISODE_UNKNOWN: 'episode_unknown',
  PREMIERE: 'premiere',
  PREMIERE_BATCH: 'premiere_batch',
  CINEMA: 'cinema',
  CINEMA_US: 'cinema_us',
  CINEMA_WORLD: 'cinema_world',
  DIGITAL: 'digital',
  DIGITAL_US: 'digital_us',
} as const;

type PlainRelease = Exclude<
  (typeof PUSH_RELEASE)[keyof typeof PUSH_RELEASE],
  'season' | 'episode' | 'episodes' | 'premiere_batch'
>;

export type PushRelease =
  | { kind: PlainRelease }
  | { kind: typeof PUSH_RELEASE.SEASON; season: number }
  | { kind: typeof PUSH_RELEASE.EPISODE; season: number; episode: number }
  | { kind: typeof PUSH_RELEASE.EPISODES; season: number; first: number; last: number }
  | { kind: typeof PUSH_RELEASE.PREMIERE_BATCH; last: number };

export type PushBannerContent =
  | { kind: typeof PUSH_BANNER.REPLY; title: PushTitle; reply: PushReply; openReplyId: string }
  | {
      kind: typeof PUSH_BANNER.THREAD;
      title: PushTitle;
      reply: PushReply;
      openReplyId: string;
      repliesCount: number;
      othersCount: number;
    }
  | { kind: typeof PUSH_BANNER.THREADS; titles: PushTitle[]; repliesCount: number }
  | { kind: typeof PUSH_BANNER.RELEASE; title: PushTitle; release: PushRelease }
  | { kind: typeof PUSH_BANNER.RELEASES; titles: PushTitle[]; hasMovies: boolean };

export interface PushBanner {
  content: PushBannerContent;
  notificationIds: string[];
  newestAt: Date;
}

export function newestOf(candidates: readonly PushCandidate[]): PushCandidate {
  return candidates.reduce((newest, candidate) =>
    candidate.createdAt > newest.createdAt ? candidate : newest,
  );
}

export function oldestOf(candidates: readonly PushCandidate[]): PushCandidate {
  return candidates.reduce((oldest, candidate) =>
    candidate.createdAt < oldest.createdAt ? candidate : oldest,
  );
}
