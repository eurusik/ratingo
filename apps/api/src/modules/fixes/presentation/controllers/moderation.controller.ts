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
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { CurrentUser } from '@/modules/auth/public';
import { DirectFixesService } from '@/modules/fixes/application/services/direct-fixes.service';
import { ImageUploadsService } from '@/modules/fixes/application/services/image-uploads.service';
import { RevisionLogService } from '@/modules/fixes/application/services/revision-log.service';
import { TitleImagesService } from '@/modules/fixes/application/services/title-images.service';

import {
  DEFAULT_REVISIONS_LIMIT,
  DirectFixRequestDto,
  DirectFixResponseDto,
  FixContextDto,
  FixPlaceQueryDto,
  RevertRequestDto,
  RevisionDetailsDto,
  RevisionFilter,
  RevisionListDto,
  RevisionListQueryDto,
  SavedChangeDto,
  TitleImagesDto,
  TitleImagesQueryDto,
} from '../dto';
import { ModeratorJwtGuard } from '../guards/moderator-jwt.guard';
import {
  toFixContextDto,
  toFixPlace,
  toRevisionDetailsDto,
  toRevisionDto,
  toTitleImagesDto,
} from '../mappers/moderation-response.mapper';

const IMAGE_LIST_LIMIT = { default: { limit: 30, ttl: 60_000 } };

@ApiTags('Moderation')
@ApiBearerAuth()
@ApiForbiddenResponse({
  description: 'MODERATION_ACCESS_REQUIRED when the person is not a moderator (any more)',
})
@UseGuards(ModeratorJwtGuard)
@Controller('moderation')
export class ModerationController {
  constructor(
    private readonly directFixes: DirectFixesService,
    private readonly revisionLog: RevisionLogService,
    private readonly titleImages: TitleImagesService,
    private readonly imageUploads: ImageUploadsService,
  ) {}

  @Get('fix-context')
  @ApiOperation({ summary: 'Texts and pictures of a title or an episode that can be fixed' })
  @ApiOkResponse({ type: FixContextDto })
  async describePlace(@Query() query: FixPlaceQueryDto): Promise<FixContextDto> {
    return toFixContextDto(await this.directFixes.describe(toFixPlace(query)));
  }

  @Get('titles/:mediaItemId/images')
  @Throttle(IMAGE_LIST_LIMIT)
  @ApiOperation({ summary: 'Posters or backdrops to choose from' })
  @ApiOkResponse({ type: TitleImagesDto })
  async listImages(
    @Param('mediaItemId', ParseUUIDPipe) mediaItemId: string,
    @Query() { kind }: TitleImagesQueryDto,
  ): Promise<TitleImagesDto> {
    return toTitleImagesDto(kind, await this.titleImages.list(mediaItemId, kind), {
      canUpload: this.imageUploads.isAvailable(),
    });
  }

  @Post('direct-fixes')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Publish our own texts and pictures at once',
    description:
      'All changes are saved together or none of them. A picture must be one of the images of the title.',
  })
  @ApiOkResponse({ type: DirectFixResponseDto })
  @ApiConflictResponse({
    description:
      'VALUE_CHANGED: the site shows another text already. TARGET_CHANGED: another episode has this number now',
  })
  async publish(
    @Body() { mediaItemId, episode, changes, clientKey }: DirectFixRequestDto,
    @CurrentUser() user: { id: string },
  ): Promise<DirectFixResponseDto> {
    const saved = await this.directFixes.publish({
      place: { mediaItemId, address: episode ? toAddress(episode) : null },
      anchor: episode?.anchor ?? null,
      changes,
      clientKey,
      actorId: user.id,
    });
    return { changes: saved.map(({ field, revisionId, seq }) => ({ field, revisionId, seq })) };
  }

  @Get('revisions')
  @ApiOperation({ summary: 'Changes of our texts, newest first' })
  @ApiOkResponse({ type: RevisionListDto })
  async listRevisions(@Query() query: RevisionListQueryDto): Promise<RevisionListDto> {
    const { revisions, nextId } = await this.revisionLog.list({
      mediaItemId: query.mediaItemId ?? null,
      onlyReverted: query.filter === RevisionFilter.REVERTED,
      search: query.search || null,
      afterId: query.cursor ?? null,
      limit: query.limit ?? DEFAULT_REVISIONS_LIMIT,
    });
    return { data: revisions.map(toRevisionDto), nextCursor: nextId };
  }

  @Get('revisions/:revisionId')
  @ApiOperation({ summary: 'One change and what a revert of it would remove' })
  @ApiOkResponse({ type: RevisionDetailsDto })
  async describeRevision(
    @Param('revisionId', ParseUUIDPipe) revisionId: string,
    @CurrentUser() user: { id: string },
  ): Promise<RevisionDetailsDto> {
    return toRevisionDetailsDto(await this.revisionLog.describe(revisionId, user.id));
  }

  @Post('revisions/:revisionId/revert')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Return the text from before a change',
    description: 'Newer changes of the same text go away too. The revert itself can be reverted.',
  })
  @ApiOkResponse({ type: SavedChangeDto })
  @ApiConflictResponse({
    description:
      'HISTORY_CHANGED, ALREADY_REVERTED, CANNOT_REVERT, or TARGET_CHANGED when another episode has this number now',
  })
  async revert(
    @Param('revisionId', ParseUUIDPipe) revisionId: string,
    @Body() { expectedHeadSeq, reason }: RevertRequestDto,
    @CurrentUser() user: { id: string },
  ): Promise<SavedChangeDto> {
    const saved = await this.revisionLog.revert({
      revisionId,
      expectedHeadSeq,
      reason: { code: reason?.code ?? null, note: reason?.note || null },
      actorId: user.id,
    });
    return { field: saved.field, revisionId: saved.revisionId, seq: saved.seq };
  }
}

function toAddress({
  seasonNumber,
  episodeNumber,
}: {
  seasonNumber: number;
  episodeNumber: number;
}) {
  return { seasonNumber, episodeNumber };
}
