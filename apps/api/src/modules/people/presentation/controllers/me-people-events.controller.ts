import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

import { CurrentUser, JwtAuthGuard } from '@/modules/auth/public';
import { PersonEventFeedService } from '@/modules/people/application/services/person-event-feed.service';

import { PersonEventFeedQueryDto, PersonEventFeedResponseDto } from '../dto/person-event-feed.dto';
import { toEventFeedQuery, toEventFeedResponseDto } from '../mappers/person-event-feed.mapper';

@ApiTags('Me: People')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('me/people/events')
export class MePeopleEventsController {
  constructor(private readonly feedService: PersonEventFeedService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'New work of followed people, one entry per title, newest first (auth: Bearer)',
  })
  @ApiOkResponse({ type: PersonEventFeedResponseDto })
  async list(
    @CurrentUser() user: { id: string },
    @Query() query: PersonEventFeedQueryDto,
  ): Promise<PersonEventFeedResponseDto> {
    const feedQuery = toEventFeedQuery(query);
    const feed = await this.feedService.getFeed(user.id, feedQuery);
    return toEventFeedResponseDto(feed, feedQuery);
  }
}
