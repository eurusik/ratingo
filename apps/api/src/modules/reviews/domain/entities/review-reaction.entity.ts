import type { ReactionType } from '../constants/review.constants';

export const REACTION_TARGET_KIND = {
  REVIEW: 'review',
  REPLY: 'reply',
} as const;

export type ReactionTargetKind = (typeof REACTION_TARGET_KIND)[keyof typeof REACTION_TARGET_KIND];

export interface ReactionTarget {
  kind: ReactionTargetKind;
  id: string;
}

export type ReactionCounts = Record<ReactionType, number>;

export interface ReactionSummary {
  counts: ReactionCounts;
  reactorsCount: number;
}

export interface ReactionState extends ReactionSummary {
  mine: ReactionType[];
}

export interface Reactor {
  user: {
    id: string;
    username: string;
    avatarUrl: string | null;
  };
  reactions: ReactionType[];
  reactedAt: Date;
}

export interface ReactorsCursor {
  reactedAt: Date;
  userId: string;
}

export interface ListReactorsQuery {
  reaction?: ReactionType;
  cursor?: ReactorsCursor;
  limit: number;
}

export interface ReactorsPage {
  counts: ReactionCounts;
  hiddenCount: number;
  data: Reactor[];
  nextCursor: ReactorsCursor | null;
}

export function emptyReactionCounts(): ReactionCounts {
  return { heart: 0, laugh: 0, wow: 0, sad: 0, fire: 0, think: 0 };
}

export function reviewTarget(id: string): ReactionTarget {
  return { kind: REACTION_TARGET_KIND.REVIEW, id };
}

export function replyTarget(id: string): ReactionTarget {
  return { kind: REACTION_TARGET_KIND.REPLY, id };
}

export function toReactionState(summary?: ReactionSummary, mine?: ReactionType[]): ReactionState {
  return {
    counts: summary?.counts ?? emptyReactionCounts(),
    reactorsCount: summary?.reactorsCount ?? 0,
    mine: mine ?? [],
  };
}
