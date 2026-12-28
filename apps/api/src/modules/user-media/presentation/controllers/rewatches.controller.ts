import {
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { CurrentUser, JwtAuthGuard } from '@/modules/auth/public';
import { RewatchesService } from '@/modules/user-media/application/rewatches.service';

@ApiTags('Me: Rewatches')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Unauthorized' })
@ApiBadRequestResponse({ description: 'The title is a movie' })
@UseGuards(JwtAuthGuard)
@Controller('user-media/:mediaItemId/rewatches/:viewingId')
export class RewatchesController {
  constructor(private readonly rewatchesService: RewatchesService) {}

  @ApiOperation({
    summary: 'Watch a show again from the first episode (auth: Bearer)',
    description:
      'The client creates the viewing id, so repeating the request starts nothing new. The id of a stopped rewatch continues it. The rewatch covers the regular episodes aired by now, and the show leaves the saved lists.',
  })
  @ApiNoContentResponse({ description: 'The rewatch is going on' })
  @ApiConflictResponse({
    description:
      'The show is not watched yet, is already being watched again, has no aired episode, or the id is already used',
  })
  @Throttle({ strict: { limit: 10, ttl: 60000 } })
  @Put()
  @HttpCode(HttpStatus.NO_CONTENT)
  async start(
    @CurrentUser() user: { id: string },
    @Param('mediaItemId', ParseUUIDPipe) mediaItemId: string,
    @Param('viewingId', ParseUUIDPipe) viewingId: string,
  ): Promise<void> {
    await this.rewatchesService.start({ userId: user.id, mediaItemId, viewingId });
  }

  @ApiOperation({
    summary: 'Stop a rewatch before its end (auth: Bearer)',
    description: 'The show is simply watched again. The episodes seen in the rewatch are kept.',
  })
  @ApiNoContentResponse({ description: 'The rewatch is over' })
  @ApiNotFoundResponse({ description: 'Rewatch not found' })
  @ApiConflictResponse({ description: 'The show is not in the library' })
  @Throttle({ strict: { limit: 10, ttl: 60000 } })
  @Post('stop')
  @HttpCode(HttpStatus.NO_CONTENT)
  async stop(
    @CurrentUser() user: { id: string },
    @Param('mediaItemId', ParseUUIDPipe) mediaItemId: string,
    @Param('viewingId', ParseUUIDPipe) viewingId: string,
  ): Promise<void> {
    await this.rewatchesService.stop({ userId: user.id, mediaItemId, viewingId });
  }

  @ApiOperation({
    summary: 'Undo the start of a rewatch (auth: Bearer)',
    description:
      'Nothing remains of the rewatch. One that is already gone or finished stays as it is, and the request succeeds.',
  })
  @ApiNoContentResponse({ description: 'The rewatch is gone' })
  @ApiConflictResponse({ description: 'The show is not in the library' })
  @Throttle({ strict: { limit: 10, ttl: 60000 } })
  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  async cancel(
    @CurrentUser() user: { id: string },
    @Param('mediaItemId', ParseUUIDPipe) mediaItemId: string,
    @Param('viewingId', ParseUUIDPipe) viewingId: string,
  ): Promise<void> {
    await this.rewatchesService.cancel({ userId: user.id, mediaItemId, viewingId });
  }
}
