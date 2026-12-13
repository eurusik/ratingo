import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';

import { DEFAULT_PAGE_SIZE } from '@/common/constants';
import { CurrentUser } from '@/modules/auth/public';
import { OptionalJwtAuthGuard } from '@/modules/auth/public';
import { ReviewReactionsService } from '@/modules/reviews/application/review-reactions.service';
import { ReviewRepliesService } from '@/modules/reviews/application/review-replies.service';
import { ReviewsService } from '@/modules/reviews/application/reviews.service';
import { REACTORS_PAGE } from '@/modules/reviews/domain/constants/review.constants';
import {
  REACTION_TARGET_KIND,
  replyTarget,
  reviewTarget,
  toReactionState,
  type ReactionTarget,
} from '@/modules/reviews/domain/entities/review-reaction.entity';
import { toReplyView, toReviewView } from '@/modules/reviews/domain/read-models/review-view';

import {
  ReplyListQueryDto,
  ReactorsPageResponseDto,
  ReactorsQueryDto,
  ReviewQueryDto,
  ReviewResponseDto,
  ReviewListResponseDto,
  ReplyResponseDto,
} from '../dto';
import { decodeReactorsCursor } from '../mappers/reactors-cursor.mapper';
import {
  toReactorsPageResponse,
  toReplyResponse,
  toReviewResponse,
} from '../mappers/review-response.mapper';

/**
 * Public endpoints for reading reviews.
 * Authentication is optional - used for enriching with the viewer's reactions.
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

  @Get('media/:mediaItemId')
  @ApiOperation({
    summary: 'List reviews for a media item',
    description: "Returns reviews for a movie/show with author info and the viewer's reactions.",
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
      REACTION_TARGET_KIND.REVIEW,
      reviews.map((review) => review.id),
      user?.id ?? null,
    );

    return {
      data: reviews.map((review) =>
        toReviewResponse(toReviewView(review, states.get(review.id) ?? toReactionState())),
      ),
      meta: {
        total,
        limit: query.limit ?? DEFAULT_PAGE_SIZE,
        offset: query.offset ?? 0,
      },
    };
  }

  @Get(':reviewId')
  @ApiOperation({
    summary: 'Get a single review',
    description: "Returns a single review with author info and the viewer's reactions.",
  })
  @ApiParam({ name: 'reviewId', type: String, description: 'Review UUID' })
  @ApiOkResponse({ type: ReviewResponseDto })
  async getById(
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
    @CurrentUser() user: { id: string } | null,
  ): Promise<ReviewResponseDto> {
    const review = await this.reviewsService.getById(reviewId);
    const states = await this.reactionsService.statesFor(
      REACTION_TARGET_KIND.REVIEW,
      [review.id],
      user?.id ?? null,
    );

    return toReviewResponse(toReviewView(review, states.get(review.id) ?? toReactionState()));
  }

  @Get(':reviewId/replies')
  @ApiOperation({
    summary: 'List replies for a review',
    description:
      "Returns all replies as one flat thread: root replies in the requested order, each followed by its children oldest first, with the viewer's reactions.",
  })
  @ApiParam({ name: 'reviewId', type: String, description: 'Review UUID' })
  @ApiOkResponse({ type: [ReplyResponseDto] })
  async listReplies(
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
    @Query() query: ReplyListQueryDto,
    @CurrentUser() user: { id: string } | null,
  ): Promise<ReplyResponseDto[]> {
    const replies = await this.repliesService.listForReview(reviewId, query.sort);
    const states = await this.reactionsService.statesFor(
      REACTION_TARGET_KIND.REPLY,
      replies.map((reply) => reply.id),
      user?.id ?? null,
    );

    return replies.map((reply) =>
      toReplyResponse(toReplyView(reply, states.get(reply.id) ?? toReactionState())),
    );
  }

  @Get(':reviewId/reactions')
  @ApiOperation({
    summary: 'Who reacted to a review',
    description:
      'Newest first, keyset paged. People with private profiles are counted in hiddenCount and never listed.',
  })
  @ApiParam({ name: 'reviewId', type: String, description: 'Review UUID' })
  @ApiOkResponse({ type: ReactorsPageResponseDto })
  async listReviewReactors(
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
    @Query() query: ReactorsQueryDto,
  ): Promise<ReactorsPageResponseDto> {
    return this.listReactors(reviewTarget(reviewId), query);
  }

  @Get('replies/:replyId/reactions')
  @ApiOperation({
    summary: 'Who reacted to a reply',
    description:
      'Newest first, keyset paged. People with private profiles are counted in hiddenCount and never listed.',
  })
  @ApiParam({ name: 'replyId', type: String, description: 'Reply UUID' })
  @ApiOkResponse({ type: ReactorsPageResponseDto })
  async listReplyReactors(
    @Param('replyId', ParseUUIDPipe) replyId: string,
    @Query() query: ReactorsQueryDto,
  ): Promise<ReactorsPageResponseDto> {
    return this.listReactors(replyTarget(replyId), query);
  }

  private async listReactors(
    target: ReactionTarget,
    query: ReactorsQueryDto,
  ): Promise<ReactorsPageResponseDto> {
    const page = await this.reactionsService.listReactors(target, {
      reaction: query.reaction,
      cursor: query.cursor ? decodeReactorsCursor(query.cursor) : undefined,
      limit: query.limit ?? REACTORS_PAGE.DEFAULT_LIMIT,
    });
    return toReactorsPageResponse(page);
  }
}
