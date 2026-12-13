import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';

import { DEFAULT_PAGE_SIZE } from '@/common/constants';
import { CurrentUser } from '@/modules/auth/public';
import { OptionalJwtAuthGuard } from '@/modules/auth/public';
import { ReviewReactionsService } from '@/modules/reviews/application/review-reactions.service';
import { ReviewViewsService } from '@/modules/reviews/application/review-views.service';
import { REACTORS_PAGE } from '@/modules/reviews/domain/constants/review.constants';
import {
  replyTarget,
  reviewTarget,
  type ReactionTarget,
} from '@/modules/reviews/domain/entities/review-reaction.entity';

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
 * Authentication is optional - used for enriching with current user's vote.
 */
@ApiTags('Public: Reviews')
@UseGuards(OptionalJwtAuthGuard)
@Controller('reviews')
export class ReviewsController {
  constructor(
    private readonly viewsService: ReviewViewsService,
    private readonly reactionsService: ReviewReactionsService,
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
    const { views, total } = await this.viewsService.listForMedia(
      {
        mediaItemId,
        sort: query.sort,
        limit: query.limit,
        offset: query.offset,
        hideSpoilers: query.hideSpoilers,
      },
      user?.id ?? null,
    );

    return {
      data: views.map(toReviewResponse),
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
    return toReviewResponse(await this.viewsService.getReview(reviewId, user?.id ?? null));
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
    const views = await this.viewsService.listReplies(reviewId, query.sort, user?.id ?? null);
    return views.map(toReplyResponse);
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
