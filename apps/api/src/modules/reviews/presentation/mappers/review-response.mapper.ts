import {
  toSpoilerLevel,
  UNKNOWN_AUTHOR_PROGRESS,
  visibleAuthorProgress,
  type AuthorProgressSnapshot,
  type SpoilerLevel,
} from '@/modules/reviews/domain/entities/author-progress.entity';
import {
  emptyReactionCounts,
  type ReactionState,
  type ReactorsPage,
} from '@/modules/reviews/domain/entities/review-reaction.entity';

import type { SpoilerLevelDto } from '../dto/author-progress.dto';
import type { ReactionStateResponseDto, ReactorsPageResponseDto } from '../dto/review-reaction.dto';

import { encodeReactorsCursor } from './reactors-cursor.mapper';

const NO_REACTIONS: ReactionState = { counts: emptyReactionCounts(), reactorsCount: 0, mine: [] };

export function toReactionStateResponse(
  state: ReactionState | undefined,
): ReactionStateResponseDto {
  const value = state ?? NO_REACTIONS;
  return { reactions: value.counts, reactorsCount: value.reactorsCount, myReactions: value.mine };
}

/**
 * Author progress and spoiler level as everyone else may see them. A hidden
 * progress also hides the spoiler episode, so the text stays blurred for all.
 */
export function toProgressFields(
  hasSpoiler: boolean,
  snapshot: AuthorProgressSnapshot,
  author: { isProfilePublic: boolean; showWatchHistory: boolean },
): { authorProgress: AuthorProgressSnapshot | null; spoiler: SpoilerLevelDto | null } {
  const authorProgress = visibleAuthorProgress(snapshot, author);
  const level = toSpoilerLevel(hasSpoiler, authorProgress ?? UNKNOWN_AUTHOR_PROGRESS);
  return { authorProgress, spoiler: level ? toSpoilerDto(level) : null };
}

function toSpoilerDto(level: SpoilerLevel): SpoilerLevelDto {
  if (level.kind === 'episode') {
    return { kind: 'episode', season: level.season, episode: level.episode };
  }
  return { kind: level.kind, season: null, episode: null };
}

export function toReactorsPageResponse(page: ReactorsPage): ReactorsPageResponseDto {
  return {
    counts: page.counts,
    hiddenCount: page.hiddenCount,
    data: page.data,
    nextCursor: page.nextCursor ? encodeReactorsCursor(page.nextCursor) : null,
  };
}
