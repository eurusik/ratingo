import {
  toSpoilerLevel,
  UNKNOWN_AUTHOR_PROGRESS,
  visibleAuthorProgress,
  type AuthorProgressSnapshot,
  type SpoilerLevel,
} from '../entities/author-progress.entity';
import { toReactionState, type ReactionState } from '../entities/review-reaction.entity';
import type { ReviewReplyWithAuthor } from '../entities/review-reply.entity';
import type { ReviewWithAuthor } from '../entities/review.entity';

interface AuthorPrivacy {
  id: string;
  username: string;
  avatarUrl: string | null;
  isProfilePublic: boolean;
  showWatchHistory: boolean;
}

export interface AuthorView {
  id: string;
  username: string | null;
  avatarUrl: string | null;
  anonymous: boolean;
}

interface ProgressView {
  authorProgress: AuthorProgressSnapshot | null;
  spoiler: SpoilerLevel | null;
}

export interface ReviewView extends ProgressView {
  id: string;
  mediaItemId: string;
  content: string;
  rating: number | null;
  hasSpoiler: boolean;
  repliesCount: number;
  reactions: ReactionState;
  threadMuted: boolean;
  author: AuthorView & { showRatings: boolean };
  createdAt: Date;
  updatedAt: Date;
}

export interface ReplyView extends ProgressView {
  id: string;
  reviewId: string;
  parentReplyId: string | null;
  replyToUsername: string | null;
  content: string | null;
  hasSpoiler: boolean;
  isDeleted: boolean;
  reactions: ReactionState;
  author: AuthorView | null;
  createdAt: Date;
  updatedAt: Date;
}

function toAuthorView(author: AuthorPrivacy): AuthorView {
  return {
    id: author.id,
    username: author.isProfilePublic ? author.username : null,
    avatarUrl: author.isProfilePublic ? author.avatarUrl : null,
    anonymous: !author.isProfilePublic,
  };
}

function toProgressView(
  hasSpoiler: boolean,
  snapshot: AuthorProgressSnapshot,
  author: AuthorPrivacy,
): ProgressView {
  const authorProgress = visibleAuthorProgress(snapshot, author);
  return {
    authorProgress,
    spoiler: toSpoilerLevel(hasSpoiler, authorProgress ?? UNKNOWN_AUTHOR_PROGRESS),
  };
}

export function toReviewView(
  review: ReviewWithAuthor,
  reactions: ReactionState,
  threadMuted = false,
): ReviewView {
  return {
    id: review.id,
    mediaItemId: review.mediaItemId,
    content: review.content,
    rating: review.author.showRatings ? review.rating : null,
    hasSpoiler: review.hasSpoiler,
    repliesCount: review.repliesCount,
    reactions,
    threadMuted,
    author: { ...toAuthorView(review.author), showRatings: review.author.showRatings },
    ...toProgressView(review.hasSpoiler, review.authorProgress, review.author),
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
  };
}

function toTombstoneView(reply: ReviewReplyWithAuthor): ReplyView {
  return {
    id: reply.id,
    reviewId: reply.reviewId,
    parentReplyId: reply.parentReplyId,
    replyToUsername: null,
    content: null,
    hasSpoiler: false,
    isDeleted: true,
    reactions: toReactionState(),
    author: null,
    authorProgress: null,
    spoiler: null,
    createdAt: reply.createdAt,
    updatedAt: reply.createdAt,
  };
}

export function toReplyView(reply: ReviewReplyWithAuthor, reactions: ReactionState): ReplyView {
  if (reply.isDeleted) return toTombstoneView(reply);
  return {
    id: reply.id,
    reviewId: reply.reviewId,
    parentReplyId: reply.parentReplyId,
    replyToUsername: reply.replyToIsPublic ? reply.replyToUsername : null,
    content: reply.content,
    hasSpoiler: reply.hasSpoiler,
    isDeleted: false,
    reactions,
    author: toAuthorView(reply.author),
    ...toProgressView(reply.hasSpoiler, reply.authorProgress, reply.author),
    createdAt: reply.createdAt,
    updatedAt: reply.updatedAt,
  };
}
