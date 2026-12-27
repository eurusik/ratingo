import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { CurrentUser, JwtAuthGuard } from '@/modules/auth/public';
import { WatchStatsService } from '@/modules/user-media/application/watch-stats.service';

import { WatchStatsDto, WatchStatsQueryDto } from '../dto/watch-stats.dto';

@ApiTags('Me: Statistics')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Unauthorized' })
@UseGuards(JwtAuthGuard)
@Controller('me/watch-stats')
export class WatchStatsController {
  constructor(private readonly watchStatsService: WatchStatsService) {}

  @ApiOperation({ summary: 'Hours, movies and episodes I watched in a period (auth: Bearer)' })
  @ApiOkResponse({ type: WatchStatsDto })
  @Get()
  async stats(
    @CurrentUser() user: { id: string },
    @Query() query: WatchStatsQueryDto,
  ): Promise<WatchStatsDto> {
    return this.watchStatsService.getStats(user.id, { mode: query.period, at: query.at }, query.tz);
  }
}
