import type { SpoilerLevel } from '@/modules/reviews/domain/entities/author-progress.entity';
import type {
  ReactionState,
  ReactorsPage,
} from '@/modules/reviews/domain/entities/review-reaction.entity';
import type { ReviewReply } from '@/modules/reviews/domain/entities/review-reply.entity';
import { legacyVoteOf } from '@/modules/reviews/domain/entities/review-vote.entity';
import type { Review } from '@/modules/reviews/domain/entities/review.entity';
import type {
  AuthorView,
  ReplyView,
  ReviewView,
} from '@/modules/reviews/domain/read-models/review-view';

import type { SpoilerLevelDto } from '../dto/author-progress.dto';
import type { ReactionStateResponseDto, ReactorsPageResponseDto } from '../dto/review-reaction.dto';
import type { ReplyMutationResponseDto, ReplyResponseDto } from '../dto/review-reply.dto';
import type { ReviewMutationResponseDto, ReviewResponseDto } from '../dto/review-response.dto';

import { encodeReactorsCursor } from './reactors-cursor.mapper';

export function toReactionStateResponse(state: ReactionState): ReactionStateResponseDto {
  return { reactions: state.counts, reactorsCount: state.reactorsCount, myReactions: state.mine };
}

function toSpoilerDto(level: SpoilerLevel | null): SpoilerLevelDto | null {
  if (!level) return null;
  if (level.kind === 'episode') {
    return { kind: 'episode', season: level.season, episode: level.episode };
  }
  return { kind: level.kind, season: null, episode: null };
}

const ANONYMOUS_AUTHOR_LABEL = 'Анонім';

function toAuthorDto(author: AuthorView): {
  id: string;
  username: string;
  avatarUrl: string | null;
  isProfilePublic: boolean;
} {
  return {
    id: author.id,
    username: author.username ?? ANONYMOUS_AUTHOR_LABEL,
    avatarUrl: author.avatarUrl,
    isProfilePublic: !author.anonymous,
  };
}

export function toReviewResponse(view: ReviewView): ReviewResponseDto {
  const legacy = legacyVoteOf(view.reactions);
  return {
    id: view.id,
    mediaItemId: view.mediaItemId,
    content: view.content,
    rating: view.rating,
    hasSpoiler: view.hasSpoiler,
    likesCount: legacy.likesCount,
    dislikesCount: legacy.dislikesCount,
    repliesCount: view.repliesCount,
    ...toReactionStateResponse(view.reactions),
    threadMuted: view.threadMuted,
    authorProgress: view.authorProgress,
    spoiler: toSpoilerDto(view.spoiler),
    createdAt: view.createdAt,
    updatedAt: view.updatedAt,
    author: { ...toAuthorDto(view.author), showRatings: view.author.showRatings },
    currentUserVote: legacy.currentVote,
  };
}

export function toReplyResponse(view: ReplyView): ReplyResponseDto {
  return {
    id: view.id,
    reviewId: view.reviewId,
    parentReplyId: view.parentReplyId,
    replyToUsername: view.replyToUsername,
    content: view.content,
    author: view.author ? toAuthorDto(view.author) : null,
    hasSpoiler: view.hasSpoiler,
    isDeleted: view.isDeleted,
    ...toReactionStateResponse(view.reactions),
    authorProgress: view.authorProgress,
    spoiler: toSpoilerDto(view.spoiler),
    createdAt: view.createdAt,
    updatedAt: view.updatedAt,
  };
}

export function toReviewMutationResponse(review: Review): ReviewMutationResponseDto {
  return {
    id: review.id,
    mediaItemId: review.mediaItemId,
    content: review.content,
    rating: review.rating,
    hasSpoiler: review.hasSpoiler,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
  };
}

export function toReplyMutationResponse(reply: ReviewReply): ReplyMutationResponseDto {
  return {
    id: reply.id,
    reviewId: reply.reviewId,
    parentReplyId: reply.parentReplyId,
    replyToUsername: reply.replyToUsername,
    content: reply.content,
    hasSpoiler: reply.hasSpoiler,
    createdAt: reply.createdAt,
    updatedAt: reply.updatedAt,
  };
}

export function toReactorsPageResponse(page: ReactorsPage): ReactorsPageResponseDto {
  return {
    counts: page.counts,
    hiddenCount: page.hiddenCount,
    data: page.data,
    nextCursor: page.nextCursor ? encodeReactorsCursor(page.nextCursor) : null,
  };
}
