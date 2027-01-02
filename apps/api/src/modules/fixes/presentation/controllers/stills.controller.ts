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
import { StillFixesService } from '@/modules/fixes/application/services/still-fixes.service';

import { ModeratedStillsDto, StillFixRequestDto, StillFixResponseDto } from '../dto';
import { ModeratorJwtGuard } from '../guards/moderator-jwt.guard';

const FIX_LIMIT = { strict: { limit: 60, ttl: 60_000 } };

@ApiTags('Moderation')
@ApiBearerAuth()
@ApiForbiddenResponse({
  description: 'MODERATION_ACCESS_REQUIRED when the person is not a moderator (any more)',
})
@UseGuards(ModeratorJwtGuard)
@Controller('moderation')
export class StillsController {
  constructor(private readonly stillFixes: StillFixesService) {}

  @Get('titles/:mediaItemId/stills')
  @ApiOperation({ summary: 'Stills of a title, shown and hidden' })
  @ApiOkResponse({ type: ModeratedStillsDto })
  list(@Param('mediaItemId', ParseUUIDPipe) mediaItemId: string): Promise<ModeratedStillsDto> {
    return this.stillFixes.list(mediaItemId);
  }

  @Post('still-fixes')
  @HttpCode(HttpStatus.OK)
  @Throttle(FIX_LIMIT)
  @ApiOperation({ summary: 'Hide one still or show it again' })
  @ApiOkResponse({ type: StillFixResponseDto })
  @ApiConflictResponse({ description: 'HISTORY_CHANGED: someone has changed this still already' })
  async publish(
    @Body() request: StillFixRequestDto,
    @CurrentUser() user: { id: string },
  ): Promise<StillFixResponseDto> {
    const change = await this.stillFixes.publish({ ...request, actorId: user.id });
    return {
      change: change && { field: change.field, revisionId: change.revisionId, seq: change.seq },
    };
  }
}
