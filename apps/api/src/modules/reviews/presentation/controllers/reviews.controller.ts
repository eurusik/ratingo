import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';

import { DEFAULT_PAGE_SIZE } from '@/common/constants';
import { CurrentUser } from '@/modules/auth/public';
import { OptionalJwtAuthGuard } from '@/modules/auth/public';
import { ReviewReactionsService } from '@/modules/reviews/application/review-reactions.service';
import { ReviewRepliesService } from '@/modules/reviews/application/review-replies.service';
import { ReviewsService } from '@/modules/reviews/application/reviews.service';
import { REACTION_TYPE, VOTE_TYPE } from '@/modules/reviews/domain/constants/review.constants';
import {
  emptyReactionCounts,
  type ReactionState,
} from '@/modules/reviews/domain/entities/review-reaction.entity';
import type { ReviewReplyWithAuthor } from '@/modules/reviews/domain/entities/review-reply.entity';
import type { ReviewWithAuthor } from '@/modules/reviews/domain/entities/review.entity';

import { ReviewQueryDto, ReviewResponseDto, ReviewListResponseDto, ReplyResponseDto } from '../dto';

/**
 * Public endpoints for reading reviews.
 * Authentication is optional - used for enriching with current user's vote.
 */
@ApiTags('Public: Reviews')
@UseGuards(OptionalJwtAuthGuard)
@Controller('reviews')
export class ReviewsController {
  constructor(
    private readonly reviewsService: ReviewsService,
    private readonly reactionsService: ReviewReactionsService,
    private readonly repliesService: ReviewRepliesService,
  ) {}

  /**
   * Lists reviews for a media item with optional user vote enrichment.
   */
  @Get('media/:mediaItemId')
  @ApiOperation({
    summary: 'List reviews for a media item',
    description:
      'Returns reviews for a movie/show with author info and optional current user vote.',
  })
  @ApiParam({ name: 'mediaItemId', type: String, description: 'Media item UUID' })
  @ApiOkResponse({ type: ReviewListResponseDto })
  async listForMedia(
    @Param('mediaItemId', ParseUUIDPipe) mediaItemId: string,
    @Query() query: ReviewQueryDto,
    @CurrentUser() user: { id: string } | null,
  ): Promise<ReviewListResponseDto> {
    const { reviews, total } = await this.reviewsService.listForMedia({
      mediaItemId,
      sort: query.sort,
      limit: query.limit,
      offset: query.offset,
      hideSpoilers: query.hideSpoilers,
    });

    const states = await this.reactionsService.statesFor(
      'review',
      reviews.map((r) => r.id),
      user?.id ?? null,
    );

    return {
      data: reviews.map((review) => this.toResponseDto(review, states.get(review.id))),
      meta: {
        total,
        limit: query.limit ?? DEFAULT_PAGE_SIZE,
        offset: query.offset ?? 0,
      },
    };
  }

  /**
   * Gets a single review by ID.
   */
  @Get(':reviewId')
  @ApiOperation({
    summary: 'Get a single review',
    description: 'Returns a single review with author info and optional current user vote.',
  })
  @ApiParam({ name: 'reviewId', type: String, description: 'Review UUID' })
  @ApiOkResponse({ type: ReviewResponseDto })
  async getById(
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
    @CurrentUser() user: { id: string } | null,
  ): Promise<ReviewResponseDto> {
    const review = await this.reviewsService.getById(reviewId);
    const states = await this.reactionsService.statesFor('review', [review.id], user?.id ?? null);

    return this.toResponseDto(review, states.get(review.id));
  }

  /**
   * Lists replies for a review.
   */
  @Get(':reviewId/replies')
  @ApiOperation({
    summary: 'List replies for a review',
    description: 'Returns all replies for a review with author info.',
  })
  @ApiParam({ name: 'reviewId', type: String, description: 'Review UUID' })
  @ApiOkResponse({ type: [ReplyResponseDto] })
  async listReplies(
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
  ): Promise<ReplyResponseDto[]> {
    const replies = await this.repliesService.listForReview(reviewId);

    return replies.map((reply) => this.toReplyResponseDto(reply));
  }

  private toReplyResponseDto(reply: ReviewReplyWithAuthor): ReplyResponseDto {
    return {
      id: reply.id,
      reviewId: reply.reviewId,
      parentReplyId: reply.parentReplyId,
      replyToUsername: reply.replyToUsername,
      content: reply.content,
      author: {
        id: reply.author.id,
        username: reply.author.isProfilePublic ? reply.author.username : 'Анонім',
        avatarUrl: reply.author.isProfilePublic ? reply.author.avatarUrl : null,
        isProfilePublic: reply.author.isProfilePublic,
      },
      createdAt: reply.createdAt,
      updatedAt: reply.updatedAt,
    };
  }

  private toResponseDto(review: ReviewWithAuthor, state?: ReactionState): ReviewResponseDto {
    const counts = state?.counts ?? emptyReactionCounts();
    const likedByMe = state?.mine.includes(REACTION_TYPE.HEART) ?? false;

    return {
      id: review.id,
      mediaItemId: review.mediaItemId,
      content: review.content,
      // Respect privacy: hide rating if author has showRatings=false
      rating: review.author.showRatings ? review.rating : null,
      hasSpoiler: review.hasSpoiler,
      likesCount: counts.heart,
      dislikesCount: 0,
      repliesCount: review.repliesCount,
      createdAt: review.createdAt,
      updatedAt: review.updatedAt,
      author: {
        id: review.author.id,
        username: review.author.isProfilePublic ? review.author.username : 'Анонім',
        avatarUrl: review.author.isProfilePublic ? review.author.avatarUrl : null,
        showRatings: review.author.showRatings,
        isProfilePublic: review.author.isProfilePublic,
      },
      currentUserVote: likedByMe ? VOTE_TYPE.LIKE : null,
    };
  }
}
