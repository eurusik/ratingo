import {
  REACTION_TYPE_VALUES,
  type ReactionType,
} from '@/modules/reviews/domain/constants/review.constants';
import type { Reactor } from '@/modules/reviews/domain/entities/review-reaction.entity';

export interface ReactorRow extends Record<string, unknown> {
  user_id: string;
  username: string;
  avatar_url: string | null;
  reactions: string[];
  reacted_at: Date | string;
}

export function isReactionType(value: string): value is ReactionType {
  return (REACTION_TYPE_VALUES as readonly string[]).includes(value);
}

export function toReactor(row: ReactorRow): Reactor {
  return {
    user: { id: row.user_id, username: row.username, avatarUrl: row.avatar_url },
    reactions: row.reactions.filter(isReactionType),
    reactedAt: row.reacted_at instanceof Date ? row.reacted_at : new Date(row.reacted_at),
  };
}
