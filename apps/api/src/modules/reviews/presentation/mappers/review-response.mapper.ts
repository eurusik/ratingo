import { VOTE_TYPE, REACTION_TYPE } from '@/modules/reviews/domain/constants/review.constants';
import type { SpoilerLevel } from '@/modules/reviews/domain/entities/author-progress.entity';
import type {
  ReactionState,
  ReactorsPage,
} from '@/modules/reviews/domain/entities/review-reaction.entity';
import type { ReviewReply } from '@/modules/reviews/domain/entities/review-reply.entity';
import type { Review } from '@/modules/reviews/domain/entities/review.entity';
import type { ReplyView, ReviewView } from '@/modules/reviews/domain/read-models/review-view';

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

export function toReviewResponse(view: ReviewView): ReviewResponseDto {
  const likedByViewer = view.reactions.mine.includes(REACTION_TYPE.HEART);
  return {
    id: view.id,
    mediaItemId: view.mediaItemId,
    content: view.content,
    rating: view.rating,
    hasSpoiler: view.hasSpoiler,
    likesCount: view.reactions.counts.heart,
    dislikesCount: 0,
    repliesCount: view.repliesCount,
    ...toReactionStateResponse(view.reactions),
    authorProgress: view.authorProgress,
    spoiler: toSpoilerDto(view.spoiler),
    createdAt: view.createdAt,
    updatedAt: view.updatedAt,
    author: view.author,
    currentUserVote: likedByViewer ? VOTE_TYPE.LIKE : null,
  };
}

export function toReplyResponse(view: ReplyView): ReplyResponseDto {
  return {
    id: view.id,
    reviewId: view.reviewId,
    parentReplyId: view.parentReplyId,
    replyToUsername: view.replyToUsername,
    content: view.content,
    author: view.author,
    hasSpoiler: view.hasSpoiler,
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
