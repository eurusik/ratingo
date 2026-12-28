import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { DEFAULT_PAGE_SIZE } from '@/common/constants';
import { CurrentUser, JwtAuthGuard } from '@/modules/auth/public';
import { ViewingsService } from '@/modules/user-media/application/viewings.service';

import { PaginatedViewingHistoryDto, ViewingHistoryQueryDto } from '../dto/viewings.dto';

@ApiTags('Me: Viewings')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Unauthorized' })
@UseGuards(JwtAuthGuard)
@Controller('me/viewings')
export class ViewingHistoryController {
  constructor(private readonly viewingsService: ViewingsService) {}

  @ApiOperation({
    summary: 'Every viewing of the titles I completed, by watch date (auth: Bearer)',
  })
  @ApiOkResponse({ type: PaginatedViewingHistoryDto })
  @Get()
  async history(
    @CurrentUser() user: { id: string },
    @Query() query: ViewingHistoryQueryDto,
  ): Promise<PaginatedViewingHistoryDto> {
    const limit = query.limit ?? DEFAULT_PAGE_SIZE;
    const offset = query.offset ?? 0;
    const { total, data } = await this.viewingsService.getHistory(user.id, limit, offset, {
      type: query.type,
      search: query.q,
    });
    return {
      data,
      meta: {
        count: data.length,
        total,
        limit,
        offset,
        hasMore: offset + data.length < total,
      },
    };
  }
}
