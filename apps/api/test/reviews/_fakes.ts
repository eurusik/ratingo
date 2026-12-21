import type { ReactionType } from '../../src/modules/reviews/domain/constants/review.constants';
import {
  emptyReactionCounts,
  type ListReactorsQuery,
  type ReactionSummary,
  type ReactionTarget,
  type ReactionTargetKind,
  type ReactorsPage,
} from '../../src/modules/reviews/domain/entities/review-reaction.entity';
import type {
  ReviewReply,
  ReviewReplyWithAuthor,
} from '../../src/modules/reviews/domain/entities/review-reply.entity';
import type { ReviewWithAuthor } from '../../src/modules/reviews/domain/entities/review.entity';

interface StoredReaction {
  kind: ReactionTargetKind;
  targetId: string;
  userId: string;
  reaction: ReactionType;
  at: number;
}

export class InMemoryReviewsStore {
  reviews = new Map<string, ReviewWithAuthor>();
  replies = new Map<string, ReviewReplyWithAuthor>();
  reactions: StoredReaction[] = [];
  privateUsers = new Set<string>();
  mutes = new Set<string>();
  private clock = 0;

  clear(): void {
    this.reviews.clear();
    this.replies.clear();
    this.reactions = [];
    this.privateUsers.clear();
    this.mutes.clear();
  }

  isLive(target: ReactionTarget): boolean {
    const row =
      target.kind === 'review' ? this.reviews.get(target.id) : this.replies.get(target.id);
    return Boolean(row && !row.isDeleted);
  }

  summary(kind: ReactionTargetKind, targetId: string): ReactionSummary {
    const rows = this.reactions.filter((r) => r.kind === kind && r.targetId === targetId);
    const counts = emptyReactionCounts();
    for (const row of rows) counts[row.reaction] += 1;
    return { counts, reactorsCount: new Set(rows.map((r) => r.userId)).size };
  }

  tick(): number {
    this.clock += 1;
    return this.clock;
  }
}

export const reviewsStore = new InMemoryReviewsStore();

function notFound(kind: ReactionTargetKind): Error {
  return Object.assign(new Error('Reaction target not found'), {
    code: kind === 'review' ? 'REVIEW_NOT_FOUND' : 'REPLY_NOT_FOUND',
  });
}

export const inMemoryReviewRepository = {
  async findById(id: string): Promise<ReviewWithAuthor | null> {
    const review = reviewsStore.reviews.get(id);
    return review && !review.isDeleted ? review : null;
  },
  async findByIdWithAuthor(id: string): Promise<ReviewWithAuthor | null> {
    return inMemoryReviewRepository.findById(id);
  },
  async findByMediaItem(options: { mediaItemId: string }) {
    const reviews = [...reviewsStore.reviews.values()].filter(
      (review) => review.mediaItemId === options.mediaItemId && !review.isDeleted,
    );
    return { reviews, total: reviews.length };
  },
};

export const inMemoryReplyRepository = {
  async findByReview(reviewId: string): Promise<ReviewReplyWithAuthor[]> {
    const replies = [...reviewsStore.replies.values()].filter(
      (reply) => reply.reviewId === reviewId,
    );
    const hasLiveChild = (id: string): boolean =>
      replies.some((child) => child.parentReplyId === id && !child.isDeleted);
    return replies.filter((reply) => !reply.isDeleted || hasLiveChild(reply.id));
  },
  async findById(id: string): Promise<ReviewReply | null> {
    return reviewsStore.replies.get(id) ?? null;
  },
  async softDelete(id: string): Promise<boolean> {
    const reply = reviewsStore.replies.get(id);
    if (!reply || reply.isDeleted) return false;
    reviewsStore.replies.set(id, { ...reply, isDeleted: true });
    return true;
  },
};

export const inMemoryReactionRepository = {
  async add(
    target: ReactionTarget,
    userId: string,
    reaction: ReactionType,
  ): Promise<ReactionSummary> {
    if (!reviewsStore.isLive(target)) throw notFound(target.kind);
    const exists = reviewsStore.reactions.some(
      (r) =>
        r.kind === target.kind &&
        r.targetId === target.id &&
        r.userId === userId &&
        r.reaction === reaction,
    );
    if (!exists) {
      reviewsStore.reactions.push({
        kind: target.kind,
        targetId: target.id,
        userId,
        reaction,
        at: reviewsStore.tick(),
      });
    }
    return reviewsStore.summary(target.kind, target.id);
  },
  async remove(
    target: ReactionTarget,
    userId: string,
    reaction: ReactionType,
  ): Promise<ReactionSummary> {
    if (!reviewsStore.isLive(target)) throw notFound(target.kind);
    reviewsStore.reactions = reviewsStore.reactions.filter(
      (r) =>
        !(
          r.kind === target.kind &&
          r.targetId === target.id &&
          r.userId === userId &&
          r.reaction === reaction
        ),
    );
    return reviewsStore.summary(target.kind, target.id);
  },
  async summariesFor(
    kind: ReactionTargetKind,
    ids: string[],
  ): Promise<Map<string, ReactionSummary>> {
    return new Map(
      ids
        .map((id): [string, ReactionSummary] => [id, reviewsStore.summary(kind, id)])
        .filter(([, summary]) => summary.reactorsCount > 0),
    );
  },
  async mineFor(
    kind: ReactionTargetKind,
    userId: string,
    ids: string[],
  ): Promise<Map<string, ReactionType[]>> {
    const result = new Map<string, ReactionType[]>();
    for (const row of reviewsStore.reactions) {
      if (row.kind !== kind || row.userId !== userId || !ids.includes(row.targetId)) continue;
      result.set(row.targetId, [...(result.get(row.targetId) ?? []), row.reaction]);
    }
    return result;
  },
  async listReactors(target: ReactionTarget, query: ListReactorsQuery): Promise<ReactorsPage> {
    const rows = reviewsStore.reactions.filter(
      (r) =>
        r.kind === target.kind &&
        r.targetId === target.id &&
        (!query.reaction || r.reaction === query.reaction),
    );
    const people = [...new Set(rows.map((r) => r.userId))];
    const listed = people.filter((id) => !reviewsStore.privateUsers.has(id));
    return {
      counts: reviewsStore.summary(target.kind, target.id).counts,
      hiddenCount: people.length - listed.length,
      data: listed.slice(0, query.limit).map((userId) => ({
        user: { id: userId, username: userId, avatarUrl: null },
        reactions: reviewsStore.reactions
          .filter((r) => r.kind === target.kind && r.targetId === target.id && r.userId === userId)
          .map((r) => r.reaction),
        reactedAt: new Date(0),
      })),
      nextCursor: null,
    };
  },
};

const muteKey = (userId: string, reviewId: string): string => `${userId}|${reviewId}`;

export const inMemoryThreadMuteRepository = {
  async mute(userId: string, reviewId: string): Promise<void> {
    reviewsStore.mutes.add(muteKey(userId, reviewId));
  },
  async unmute(userId: string, reviewId: string): Promise<void> {
    reviewsStore.mutes.delete(muteKey(userId, reviewId));
  },
  async mutedReviewIds(userId: string, reviewIds: string[]): Promise<Set<string>> {
    return new Set(reviewIds.filter((id) => reviewsStore.mutes.has(muteKey(userId, id))));
  },
};

export const fakeProgressReader = {
  getProgress: async () => null,
  countTracked: async () => ({ shows: 0, movies: 0 }),
};
