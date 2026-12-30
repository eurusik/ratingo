import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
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
import {
  TrailerFixesService,
  type TrailerChoice,
} from '@/modules/fixes/application/services/trailer-fixes.service';
import { MAX_SHOWN_TRAILERS } from '@/modules/fixes/domain/constants/trailer.constants';

import {
  TitleTrailersDto,
  TrailerFixRequestDto,
  TrailerFixResponseDto,
  TrailerLookupDto,
  TrailerLookupRequestDto,
} from '../dto';
import { ModeratorJwtGuard } from '../guards/moderator-jwt.guard';

const LOOKUP_LIMIT = { strict: { limit: 20, ttl: 60_000 } };
const FIX_LIMIT = { strict: { limit: 30, ttl: 60_000 } };

@ApiTags('Moderation')
@ApiBearerAuth()
@ApiForbiddenResponse({
  description: 'MODERATION_ACCESS_REQUIRED when the person is not a moderator (any more)',
})
@UseGuards(ModeratorJwtGuard)
@Controller('moderation')
export class TrailersController {
  constructor(private readonly trailerFixes: TrailerFixesService) {}

  @Get('titles/:mediaItemId/trailers')
  @ApiOperation({ summary: 'Trailers of a title, shown and hidden' })
  @ApiOkResponse({ type: TitleTrailersDto })
  async list(@Param('mediaItemId', ParseUUIDPipe) mediaItemId: string): Promise<TitleTrailersDto> {
    return toTitleTrailersDto(await this.trailerFixes.list(mediaItemId));
  }

  @Post('trailer-lookups')
  @HttpCode(HttpStatus.OK)
  @Throttle(LOOKUP_LIMIT)
  @ApiOperation({ summary: 'Find a video by its link before it is added' })
  @ApiOkResponse({ type: TrailerLookupDto })
  lookUp(@Body() { mediaItemId, url }: TrailerLookupRequestDto): Promise<TrailerLookupDto> {
    return this.trailerFixes.lookUp(mediaItemId, url);
  }

  @Post('trailer-fixes')
  @HttpCode(HttpStatus.OK)
  @Throttle(FIX_LIMIT)
  @ApiOperation({ summary: 'Add, rename, hide or show one trailer at once' })
  @ApiOkResponse({ type: TrailerFixResponseDto })
  @ApiConflictResponse({ description: 'HISTORY_CHANGED: someone has changed this trailer already' })
  async publish(
    @Body() request: TrailerFixRequestDto,
    @CurrentUser() user: { id: string },
  ): Promise<TrailerFixResponseDto> {
    const { change, trailers } = await this.trailerFixes.publish({ ...request, actorId: user.id });
    return {
      change: change && {
        field: change.field,
        revisionId: change.revisionId,
        seq: change.seq,
      },
      trailers: toTitleTrailersDto(trailers),
    };
  }
}

function toTitleTrailersDto(trailers: TrailerChoice): TitleTrailersDto {
  return { ...trailers, limit: MAX_SHOWN_TRAILERS };
}
