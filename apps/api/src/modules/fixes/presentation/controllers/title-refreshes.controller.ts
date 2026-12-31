import {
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
  ApiAcceptedResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { CurrentUser } from '@/modules/auth/public';
import { TitleRefreshService } from '@/modules/fixes/application/services/title-refresh.service';

import { TitleRefreshDto, TitleRefreshParamsDto } from '../dto';
import { ModeratorJwtGuard } from '../guards/moderator-jwt.guard';

const START_LIMIT = { strict: { limit: 10, ttl: 60_000 } };

@ApiTags('Moderation')
@ApiBearerAuth()
@ApiForbiddenResponse({
  description: 'MODERATION_ACCESS_REQUIRED when the person is not a moderator (any more)',
})
@UseGuards(ModeratorJwtGuard)
@Controller('moderation')
export class TitleRefreshesController {
  constructor(private readonly titleRefresh: TitleRefreshService) {}

  @Post('titles/:mediaItemId/refresh')
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle(START_LIMIT)
  @ApiOperation({
    summary: 'Take fresh data of a title from its sources',
    description:
      'Our texts, pictures and trailers stay. Two requests for one title share one refresh.',
  })
  @ApiAcceptedResponse({ type: TitleRefreshDto })
  @ApiNotFoundResponse({ description: 'MEDIA_NOT_FOUND: no such title on the site' })
  start(
    @Param('mediaItemId', ParseUUIDPipe) mediaItemId: string,
    @CurrentUser() user: { id: string },
  ): Promise<TitleRefreshDto> {
    return this.titleRefresh.start(mediaItemId, user.id);
  }

  @Get('title-refreshes/:refreshId')
  @ApiOperation({ summary: 'How a refresh is going' })
  @ApiOkResponse({ type: TitleRefreshDto })
  @ApiNotFoundResponse({ description: 'RESOURCE_NOT_FOUND: finished over an hour ago or unknown' })
  describe(@Param() { refreshId }: TitleRefreshParamsDto): Promise<TitleRefreshDto> {
    return this.titleRefresh.describe(refreshId);
  }
}
