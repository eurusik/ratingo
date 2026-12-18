import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { ImageMapper } from '@/common/mappers/image.mapper';
import { CurrentUser, JwtAuthGuard } from '@/modules/auth/public';
import { ImportReviewService } from '@/modules/user-media/application/import-review.service';
import {
  type ImportReviewMissingTitle,
  type ImportReviewShow,
  type ImportTitleCandidate,
} from '@/modules/user-media/domain/entities/import-review';

import {
  ImportCandidatesQueryDto,
  ImportReviewDto,
  type ImportReviewMissingTitleDto,
  ImportReviewSummaryDto,
  type ImportReviewShowDto,
  ImportTitleCandidateDto,
  MarkShowsWatchedDto,
  MatchImportItemDto,
  ShowsWatchedDto,
} from '../dto/import-review.dto';

const toMissingTitleDto = (item: ImportReviewMissingTitle): ImportReviewMissingTitleDto => ({
  ...item,
  importedAt: item.importedAt.toISOString(),
});

const toShowDto = ({
  posterPath,
  releaseDate,
  ...show
}: ImportReviewShow): ImportReviewShowDto => ({
  ...show,
  poster: ImageMapper.toPoster(posterPath),
  year: releaseDate?.getUTCFullYear() ?? null,
});

const toCandidateDto = ({
  posterPath,
  ...candidate
}: ImportTitleCandidate): ImportTitleCandidateDto => ({
  ...candidate,
  poster: ImageMapper.toPoster(posterPath),
});

@ApiTags('Me: Library')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Unauthorized' })
@UseGuards(JwtAuthGuard)
@Controller('user-media/import/review')
export class ImportReviewController {
  constructor(private readonly importReviewService: ImportReviewService) {}

  @ApiOperation({
    summary:
      'Imported titles that need the user: not found, or shows with unknown progress (auth: Bearer)',
  })
  @ApiOkResponse({ type: ImportReviewDto })
  @Get()
  async getReview(@CurrentUser() user: { id: string }): Promise<ImportReviewDto> {
    const review = await this.importReviewService.getReview(user.id);
    return {
      missingTitles: review.missingTitles.map(toMissingTitleDto),
      showsWithoutProgress: review.showsWithoutProgress.map(toShowDto),
    };
  }

  @ApiOperation({
    summary: 'How many imported items still wait for review, for the hint (auth: Bearer)',
  })
  @ApiOkResponse({ type: ImportReviewSummaryDto })
  @Get('summary')
  getSummary(@CurrentUser() user: { id: string }): Promise<ImportReviewSummaryDto> {
    return this.importReviewService.getSummary(user.id);
  }

  @ApiOperation({ summary: 'Never show the review hint on the watched list again (auth: Bearer)' })
  @ApiNoContentResponse({ description: 'Done; repeating it does nothing' })
  @Post('hint/dismiss')
  @HttpCode(HttpStatus.NO_CONTENT)
  async dismissHint(@CurrentUser() user: { id: string }): Promise<void> {
    await this.importReviewService.dismissHint(user.id);
  }

  @ApiOperation({ summary: 'TMDB titles that may be the one from the file (auth: Bearer)' })
  @ApiOkResponse({ type: ImportTitleCandidateDto, isArray: true })
  @ApiNotFoundResponse({ description: 'No such import item for this user' })
  @Throttle({ strict: { limit: 30, ttl: 60000 } })
  @Get(':itemId/candidates')
  async getCandidates(
    @CurrentUser() user: { id: string },
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Query() query: ImportCandidatesQueryDto,
  ): Promise<ImportTitleCandidateDto[]> {
    const candidates = await this.importReviewService.findCandidates(user.id, itemId, query.query);
    return candidates.map(toCandidateDto);
  }

  @ApiOperation({
    summary: 'Link a title that was not found to the chosen one and import it (auth: Bearer)',
  })
  @ApiBody({ type: MatchImportItemDto })
  @ApiNoContentResponse({
    description: 'Linked; the title shows up in the library once it is in the catalog',
  })
  @ApiNotFoundResponse({ description: 'No such import item, or no such title in TMDB' })
  @ApiConflictResponse({ description: 'The item is not waiting for review' })
  @Throttle({ strict: { limit: 30, ttl: 60000 } })
  @Post(':itemId/match')
  @HttpCode(HttpStatus.NO_CONTENT)
  async match(
    @CurrentUser() user: { id: string },
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() body: MatchImportItemDto,
  ): Promise<void> {
    await this.importReviewService.match(user.id, itemId, { tmdbId: body.tmdbId, type: body.type });
  }

  @ApiOperation({
    summary:
      'Mark every aired episode of these imported shows watched and take them off the list (auth: Bearer)',
  })
  @ApiBody({ type: MarkShowsWatchedDto })
  @ApiOkResponse({ type: ShowsWatchedDto })
  @ApiNotFoundResponse({ description: 'One of the items is not this user’s' })
  @Throttle({ strict: { limit: 10, ttl: 60000 } })
  @Post('shows/watched')
  @HttpCode(HttpStatus.OK)
  async markShowsWatched(
    @CurrentUser() user: { id: string },
    @Body() body: MarkShowsWatchedDto,
  ): Promise<ShowsWatchedDto> {
    return this.importReviewService.markShowsWatched(user.id, body.itemIds);
  }

  @ApiOperation({
    summary: 'Take an item off the review list, together with its duplicates (auth: Bearer)',
  })
  @ApiNoContentResponse({ description: 'Done; repeating it does nothing' })
  @ApiNotFoundResponse({ description: 'No such import item for this user' })
  @ApiConflictResponse({ description: 'The item is not waiting for review' })
  @Post(':itemId/dismiss')
  @HttpCode(HttpStatus.NO_CONTENT)
  async dismiss(
    @CurrentUser() user: { id: string },
    @Param('itemId', ParseUUIDPipe) itemId: string,
  ): Promise<void> {
    await this.importReviewService.dismiss(user.id, itemId);
  }
}
