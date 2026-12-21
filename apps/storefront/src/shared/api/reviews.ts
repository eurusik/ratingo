import type { GetQuery, components } from '@ratingo/api-contract';
import { apiDelete, apiGet, apiGetOrNull, apiPatch, apiPost, apiPut } from '@ratingo/web-core/api';
import type { MediaType } from './catalog';
import { cacheOptions, type CatalogCache } from './request-cache';

export type Review = components['schemas']['ReviewResponseDto'];
export type ReviewReply = components['schemas']['ReplyResponseDto'];
export type ReactionCounts = components['schemas']['ReactionCountsDto'];
export type ReactionState = components['schemas']['ReactionStateResponseDto'];
export type Reaction = components['schemas']['ReactionRequestDto']['reaction'];
export type Reactor = components['schemas']['ReactorDto'];
export type ReactorsPage = components['schemas']['ReactorsPageResponseDto'];
export type AuthorProgress = components['schemas']['AuthorProgressDto'];
export type SpoilerLevel = components['schemas']['SpoilerLevelDto'];
export type ReplySort = NonNullable<
  NonNullable<GetQuery<'/api/reviews/{reviewId}/replies'>>['sort']
>;
type ReviewList = components['schemas']['ReviewListResponseDto'];
type ReviewMutation = components['schemas']['ReviewMutationResponseDto'];
type CreateReview = components['schemas']['CreateReviewDto'];
type UpdateReview = components['schemas']['UpdateReviewDto'];
type ReviewVote = components['schemas']['ReviewVoteDto'];
type VoteResult = components['schemas']['VoteResultDto'];
type CreateReply = components['schemas']['CreateReplyDto'];
type CreateReport = components['schemas']['CreateReportDto'];
type ReactionRequest = components['schemas']['ReactionRequestDto'];
type ReplyMutation = components['schemas']['ReplyMutationResponseDto'];
type ReportResult = components['schemas']['ReportResponseDto'];

export type ReviewSort = 'most_liked' | 'newest' | 'oldest';
export type VoteType = ReviewVote['voteType'];
export type ReportReason = CreateReport['reason'];

export interface ReviewPage {
  reviews: Review[];
  total: number;
}

interface ReviewMeta {
  total?: number;
}

export interface ReviewDraft {
  content: string;
  rating: number;
  hasSpoiler: boolean;
}

export interface ReplyDraft {
  content: string;
  hasSpoiler?: boolean;
  parentReplyId?: string;
  replyToUsername?: string;
}

export interface ReactionTarget {
  type: 'review' | 'reply';
  id: string;
}

interface ReactorsQuery {
  reaction?: Reaction | null;
  cursor?: string | null;
}

const REACTORS_PAGE_SIZE = 30;

function targetPath({ type, id }: ReactionTarget): string {
  return type === 'review' ? `reviews/${id}` : `reviews/replies/${id}`;
}

interface ReviewPageQuery {
  sort: ReviewSort;
  limit: number;
  offset: number;
}

export const reviewsApi = {
  async listForMedia(
    mediaItemId: string,
    query: ReviewPageQuery,
    cache?: CatalogCache,
  ): Promise<ReviewPage> {
    const list = await apiGet<ReviewList>(`reviews/media/${mediaItemId}`, {
      searchParams: { ...query },
      ...cacheOptions(cache),
    });
    const meta = list.meta as ReviewMeta;
    return { reviews: list.data, total: meta.total ?? list.data.length };
  },

  getById(reviewId: string): Promise<Review> {
    return apiGet<Review>(`reviews/${reviewId}`);
  },

  async getMine(mediaItemId: string): Promise<Review | null> {
    const mine = await apiGetOrNull<ReviewMutation>(`me/reviews/media/${mediaItemId}`);
    return mine ? reviewsApi.getById(mine.id) : null;
  },

  create(mediaItemId: string, mediaType: MediaType, draft: ReviewDraft): Promise<ReviewMutation> {
    return apiPost<ReviewMutation>('me/reviews', {
      mediaItemId,
      mediaType,
      ...draft,
    } satisfies CreateReview);
  },

  update(reviewId: string, draft: ReviewDraft): Promise<ReviewMutation> {
    return apiPatch<ReviewMutation>(`me/reviews/${reviewId}`, draft satisfies UpdateReview);
  },

  delete(reviewId: string): Promise<void> {
    return apiDelete(`me/reviews/${reviewId}`);
  },

  vote(reviewId: string, voteType: VoteType): Promise<VoteResult> {
    return apiPost<VoteResult>(`me/reviews/${reviewId}/vote`, { voteType } satisfies ReviewVote);
  },

  unvote(reviewId: string): Promise<VoteResult> {
    return apiDelete<VoteResult>(`me/reviews/${reviewId}/vote`);
  },

  react(target: ReactionTarget, reaction: Reaction): Promise<ReactionState> {
    return apiPut<ReactionState>(`me/${targetPath(target)}/reaction`, {
      reaction,
    } satisfies ReactionRequest);
  },

  unreact(target: ReactionTarget, reaction: Reaction): Promise<ReactionState> {
    return apiDelete<ReactionState>(`me/${targetPath(target)}/reaction`, {
      searchParams: { reaction },
    });
  },

  listReactors(
    target: ReactionTarget,
    { reaction, cursor }: ReactorsQuery = {},
  ): Promise<ReactorsPage> {
    return apiGet<ReactorsPage>(`${targetPath(target)}/reactions`, {
      searchParams: {
        limit: REACTORS_PAGE_SIZE,
        ...(reaction ? { reaction } : {}),
        ...(cursor ? { cursor } : {}),
      },
    });
  },

  mute(reviewId: string): Promise<unknown> {
    return apiPut(`me/reviews/${reviewId}/mute`);
  },

  unmute(reviewId: string): Promise<unknown> {
    return apiDelete<unknown>(`me/reviews/${reviewId}/mute`);
  },

  listReplies(reviewId: string, sort: ReplySort): Promise<ReviewReply[]> {
    return apiGet<ReviewReply[]>(`reviews/${reviewId}/replies`, { searchParams: { sort } });
  },

  deleteReply(replyId: string): Promise<void> {
    return apiDelete(`me/reviews/replies/${replyId}`);
  },

  createReply(reviewId: string, draft: ReplyDraft): Promise<ReplyMutation> {
    return apiPost<ReplyMutation>(`me/reviews/${reviewId}/replies`, draft satisfies CreateReply);
  },

  report(reviewId: string, reason: ReportReason, details?: string): Promise<ReportResult> {
    return apiPost<ReportResult>(`me/reviews/${reviewId}/report`, {
      reason,
      details,
    } satisfies CreateReport);
  },
} as const;
