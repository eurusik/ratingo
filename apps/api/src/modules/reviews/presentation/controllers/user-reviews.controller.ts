import {
  Controller,
  Post,
  Patch,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Body,
  Put,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiOkResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiParam,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { CurrentUser } from '@/modules/auth/public';
import { JwtAuthGuard } from '@/modules/auth/public';
import { ReviewReactionsService } from '@/modules/reviews/application/review-reactions.service';
import { ReviewRepliesService } from '@/modules/reviews/application/review-replies.service';
import { ReviewReportsService } from '@/modules/reviews/application/review-reports.service';
import { ReviewThreadMutesService } from '@/modules/reviews/application/review-thread-mutes.service';
import { ReviewVotesService } from '@/modules/reviews/application/review-votes.service';
import { ReviewsService } from '@/modules/reviews/application/reviews.service';
import {
  REACTION_THROTTLE,
  type ReactionType,
} from '@/modules/reviews/domain/constants/review.constants';
import {
  replyTarget,
  reviewTarget,
  type ReactionTarget,
} from '@/modules/reviews/domain/entities/review-reaction.entity';

import {
  CreateReviewDto,
  UpdateReviewDto,
  ReviewVoteDto,
  VoteResultDto,
  ReviewMutationResponseDto,
  CreateReplyDto,
  ReplyMutationResponseDto,
  CreateReportDto,
  ReportResponseDto,
  ReactionRequestDto,
  ReactionStateResponseDto,
  RemoveReactionQueryDto,
  ThreadMuteResponseDto,
} from '../dto';
import {
  toReactionStateResponse,
  toReplyMutationResponse,
  toReviewMutationResponse,
} from '../mappers/review-response.mapper';

/**
 * Authenticated endpoints for user reviews (CRUD + voting).
 */
@ApiTags('Me: Reviews')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('me/reviews')
export class UserReviewsController {
  constructor(
    private readonly reviewsService: ReviewsService,
    private readonly votesService: ReviewVotesService,
    private readonly repliesService: ReviewRepliesService,
    private readonly reportsService: ReviewReportsService,
    private readonly reactionsService: ReviewReactionsService,
    private readonly mutesService: ReviewThreadMutesService,
  ) {}

  /**
   * Creates a new review.
   * One review per user per media item.
   */
  @Post()
  @ApiOperation({ summary: 'Create a review (auth: Bearer)' })
  @ApiCreatedResponse({ type: ReviewMutationResponseDto, description: 'Review created' })
  async create(
    @CurrentUser() user: { id: string },
    @Body() body: CreateReviewDto,
  ): Promise<ReviewMutationResponseDto> {
    const review = await this.reviewsService.create({
      userId: user.id,
      mediaItemId: body.mediaItemId,
      content: body.content,
      rating: body.rating,
      hasSpoiler: body.hasSpoiler,
      mediaType: body.mediaType,
    });

    return toReviewMutationResponse(review);
  }

  /**
   * Gets the current user's review for a media item.
   */
  @Get('media/:mediaItemId')
  @ApiOperation({ summary: 'Get my review for a media item (auth: Bearer)' })
  @ApiParam({ name: 'mediaItemId', type: String, description: 'Media item UUID' })
  @ApiOkResponse({ type: ReviewMutationResponseDto, description: 'Review found' })
  async getMyReviewForMedia(
    @CurrentUser() user: { id: string },
    @Param('mediaItemId', ParseUUIDPipe) mediaItemId: string,
  ): Promise<ReviewMutationResponseDto | null> {
    const review = await this.reviewsService.getUserReviewForMedia(user.id, mediaItemId);

    if (!review) {
      return null;
    }

    return toReviewMutationResponse(review);
  }

  /**
   * Updates an existing review.
   * Only the author can update.
   */
  @Patch(':reviewId')
  @ApiOperation({ summary: 'Update my review (auth: Bearer)' })
  @ApiParam({ name: 'reviewId', type: String, description: 'Review UUID' })
  @ApiOkResponse({ type: ReviewMutationResponseDto, description: 'Review updated' })
  async update(
    @CurrentUser() user: { id: string },
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
    @Body() body: UpdateReviewDto,
  ): Promise<ReviewMutationResponseDto> {
    const review = await this.reviewsService.update(reviewId, user.id, {
      content: body.content,
      rating: body.rating,
      hasSpoiler: body.hasSpoiler,
    });

    return toReviewMutationResponse(review);
  }

  /**
   * Deletes a review.
   * Only the author can delete.
   */
  @Delete(':reviewId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete my review (auth: Bearer)' })
  @ApiParam({ name: 'reviewId', type: String, description: 'Review UUID' })
  @ApiNoContentResponse({ description: 'Review deleted' })
  async delete(
    @CurrentUser() user: { id: string },
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
  ): Promise<void> {
    await this.reviewsService.delete(reviewId, user.id);
  }

  @Post(':reviewId/vote')
  @ApiOperation({
    summary: 'Vote on a review (auth: Bearer)',
    description: 'Legacy: like adds a heart reaction, dislike changes nothing.',
    deprecated: true,
  })
  @ApiParam({ name: 'reviewId', type: String, description: 'Review UUID' })
  @ApiCreatedResponse({ type: VoteResultDto, description: 'Vote registered' })
  async vote(
    @CurrentUser() user: { id: string },
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
    @Body() body: ReviewVoteDto,
  ): Promise<VoteResultDto> {
    const result = await this.votesService.vote(user.id, reviewId, body.voteType);

    return {
      action: result.action,
      currentVote: result.currentVote,
    };
  }

  @Delete(':reviewId/vote')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Remove vote from a review (auth: Bearer)',
    description: 'Legacy: removes the heart reaction.',
    deprecated: true,
  })
  @ApiParam({ name: 'reviewId', type: String, description: 'Review UUID' })
  @ApiOkResponse({ type: VoteResultDto, description: 'Vote removed' })
  async unvote(
    @CurrentUser() user: { id: string },
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
  ): Promise<VoteResultDto> {
    const result = await this.votesService.unvote(user.id, reviewId);

    return {
      action: result.action,
      currentVote: null,
    };
  }

  @Put(':reviewId/reaction')
  @Throttle({ strict: REACTION_THROTTLE })
  @ApiOperation({ summary: 'React to a review (auth: Bearer)' })
  @ApiParam({ name: 'reviewId', type: String, description: 'Review UUID' })
  @ApiOkResponse({ type: ReactionStateResponseDto })
  async reactToReview(
    @CurrentUser() user: { id: string },
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
    @Body() body: ReactionRequestDto,
  ): Promise<ReactionStateResponseDto> {
    return this.react(user.id, reviewTarget(reviewId), body.reaction);
  }

  @Delete(':reviewId/reaction')
  @Throttle({ strict: REACTION_THROTTLE })
  @ApiOperation({ summary: 'Remove a reaction from a review (auth: Bearer)' })
  @ApiParam({ name: 'reviewId', type: String, description: 'Review UUID' })
  @ApiOkResponse({ type: ReactionStateResponseDto })
  async unreactToReview(
    @CurrentUser() user: { id: string },
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
    @Query() query: RemoveReactionQueryDto,
  ): Promise<ReactionStateResponseDto> {
    return this.unreact(user.id, reviewTarget(reviewId), query.reaction);
  }

  @Put('replies/:replyId/reaction')
  @Throttle({ strict: REACTION_THROTTLE })
  @ApiOperation({ summary: 'React to a reply (auth: Bearer)' })
  @ApiParam({ name: 'replyId', type: String, description: 'Reply UUID' })
  @ApiOkResponse({ type: ReactionStateResponseDto })
  async reactToReply(
    @CurrentUser() user: { id: string },
    @Param('replyId', ParseUUIDPipe) replyId: string,
    @Body() body: ReactionRequestDto,
  ): Promise<ReactionStateResponseDto> {
    return this.react(user.id, replyTarget(replyId), body.reaction);
  }

  @Delete('replies/:replyId/reaction')
  @Throttle({ strict: REACTION_THROTTLE })
  @ApiOperation({ summary: 'Remove a reaction from a reply (auth: Bearer)' })
  @ApiParam({ name: 'replyId', type: String, description: 'Reply UUID' })
  @ApiOkResponse({ type: ReactionStateResponseDto })
  async unreactToReply(
    @CurrentUser() user: { id: string },
    @Param('replyId', ParseUUIDPipe) replyId: string,
    @Query() query: RemoveReactionQueryDto,
  ): Promise<ReactionStateResponseDto> {
    return this.unreact(user.id, replyTarget(replyId), query.reaction);
  }

  // ============================================================================
  // Replies
  // ============================================================================

  /**
   * Creates a reply to a review.
   */
  @Post(':reviewId/replies')
  @ApiOperation({ summary: 'Create a reply to a review (auth: Bearer)' })
  @ApiParam({ name: 'reviewId', type: String, description: 'Review UUID' })
  @ApiCreatedResponse({ type: ReplyMutationResponseDto, description: 'Reply created' })
  async createReply(
    @CurrentUser() user: { id: string },
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
    @Body() body: CreateReplyDto,
  ): Promise<ReplyMutationResponseDto> {
    const reply = await this.repliesService.create({
      userId: user.id,
      reviewId,
      parentReplyId: body.parentReplyId,
      replyToUsername: body.replyToUsername,
      content: body.content,
      hasSpoiler: body.hasSpoiler,
    });

    return toReplyMutationResponse(reply);
  }

  /**
   * Deletes a reply.
   * Only the author can delete their reply.
   */
  @Delete('replies/:replyId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete my reply (auth: Bearer)' })
  @ApiParam({ name: 'replyId', type: String, description: 'Reply UUID' })
  @ApiNoContentResponse({ description: 'Reply deleted' })
  async deleteReply(
    @CurrentUser() user: { id: string },
    @Param('replyId', ParseUUIDPipe) replyId: string,
  ): Promise<void> {
    await this.repliesService.delete(replyId, user.id);
  }

  // ============================================================================
  // Reports
  // ============================================================================

  /**
   * Reports a review for moderation.
   * One report per user per review.
   */
  @Post(':reviewId/report')
  @ApiOperation({ summary: 'Report a review (auth: Bearer)' })
  @ApiParam({ name: 'reviewId', type: String, description: 'Review UUID' })
  @ApiCreatedResponse({ type: ReportResponseDto, description: 'Report submitted' })
  async report(
    @CurrentUser() user: { id: string },
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
    @Body() body: CreateReportDto,
  ): Promise<ReportResponseDto> {
    const report = await this.reportsService.create({
      userId: user.id,
      reviewId,
      reason: body.reason,
      details: body.details,
    });

    return {
      id: report.id,
      reviewId: report.reviewId,
      reason: report.reason,
      details: report.details,
      status: report.status,
      createdAt: report.createdAt,
    };
  }

  @Put(':reviewId/mute')
  @ApiOperation({ summary: 'Stop reply notifications for a review thread (auth: Bearer)' })
  @ApiParam({ name: 'reviewId', type: String, description: 'Review UUID' })
  @ApiOkResponse({ type: ThreadMuteResponseDto })
  async muteThread(
    @CurrentUser() user: { id: string },
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
  ): Promise<ThreadMuteResponseDto> {
    return { threadMuted: await this.mutesService.mute(user.id, reviewId) };
  }

  @Delete(':reviewId/mute')
  @ApiOperation({ summary: 'Resume reply notifications for a review thread (auth: Bearer)' })
  @ApiParam({ name: 'reviewId', type: String, description: 'Review UUID' })
  @ApiOkResponse({ type: ThreadMuteResponseDto })
  async unmuteThread(
    @CurrentUser() user: { id: string },
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
  ): Promise<ThreadMuteResponseDto> {
    return { threadMuted: await this.mutesService.unmute(user.id, reviewId) };
  }

  private async react(
    userId: string,
    target: ReactionTarget,
    reaction: ReactionType,
  ): Promise<ReactionStateResponseDto> {
    return toReactionStateResponse(await this.reactionsService.react(userId, target, reaction));
  }

  private async unreact(
    userId: string,
    target: ReactionTarget,
    reaction: ReactionType,
  ): Promise<ReactionStateResponseDto> {
    return toReactionStateResponse(await this.reactionsService.unreact(userId, target, reaction));
  }
}
