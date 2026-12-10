import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import { OffsetPaginationQueryDto } from '@/common/dtos';
import { CurrentUser, JwtAuthGuard } from '@/modules/auth/public';
import { PersonFollowService } from '@/modules/people/application/services/person-follow.service';
import { PersonProgressService } from '@/modules/people/application/services/person-progress.service';

import {
  FollowedPersonIdsResponseDto,
  FollowPersonRequestDto,
  FollowPersonResponseDto,
  PersonFollowDto,
  PaginatedFollowedPeopleResponseDto,
  PaginatedUpcomingTitlesResponseDto,
  PersonProgressResponseDto,
  UnfollowPersonResponseDto,
} from '../dto/me-people.dto';
import { PersonParamsDto } from '../dto/person-params.dto';
import {
  toFollowedPersonDto,
  toPageRequest,
  toPersonFollowDto,
  toPaginationMeta,
  toProgressDto,
  toUpcomingTitleDto,
} from '../mappers/me-people.mapper';

const NO_STORE = 'private, no-store';

@ApiTags('Me: People')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('me/people')
export class MePeopleController {
  constructor(
    private readonly followService: PersonFollowService,
    private readonly progressService: PersonProgressService,
  ) {}

  @Get()
  @Header('Cache-Control', NO_STORE)
  @ApiOperation({ summary: 'List followed people, newest follow first (auth: Bearer)' })
  @ApiOkResponse({ type: PaginatedFollowedPeopleResponseDto })
  async list(
    @CurrentUser() user: { id: string },
    @Query() query: OffsetPaginationQueryDto,
  ): Promise<PaginatedFollowedPeopleResponseDto> {
    const page = toPageRequest(query);
    const result = await this.followService.listFollowed(user.id, page);
    return { data: result.items.map(toFollowedPersonDto), meta: toPaginationMeta(page, result) };
  }

  @Get('ids')
  @Header('Cache-Control', NO_STORE)
  @ApiOperation({ summary: 'TMDB ids of all followed people (auth: Bearer)' })
  @ApiOkResponse({ type: FollowedPersonIdsResponseDto })
  async ids(@CurrentUser() user: { id: string }): Promise<FollowedPersonIdsResponseDto> {
    return { tmdbIds: await this.followService.listFollowedTmdbIds(user.id) };
  }

  @Get('upcoming')
  @Header('Cache-Control', NO_STORE)
  @ApiOperation({
    summary: 'Upcoming titles of followed people, dated first, then undated (auth: Bearer)',
  })
  @ApiOkResponse({ type: PaginatedUpcomingTitlesResponseDto })
  async upcoming(
    @CurrentUser() user: { id: string },
    @Query() query: OffsetPaginationQueryDto,
  ): Promise<PaginatedUpcomingTitlesResponseDto> {
    const page = toPageRequest(query);
    const result = await this.followService.listUpcoming(user.id, page);
    return { data: result.items.map(toUpcomingTitleDto), meta: toPaginationMeta(page, result) };
  }

  @Get(':tmdbId/progress')
  @Header('Cache-Control', NO_STORE)
  @ApiOperation({ summary: 'Seen / in progress / total per role for a person (auth: Bearer)' })
  @ApiOkResponse({ type: PersonProgressResponseDto })
  @ApiNotFoundResponse({ description: 'Unknown person' })
  async progress(
    @CurrentUser() user: { id: string },
    @Param() params: PersonParamsDto,
  ): Promise<PersonProgressResponseDto> {
    return toProgressDto(await this.progressService.getProgress(user.id, params.tmdbId));
  }

  @Get(':tmdbId/follow')
  @Header('Cache-Control', NO_STORE)
  @ApiOperation({ summary: 'Follow settings of one followed person (auth: Bearer)' })
  @ApiOkResponse({ type: PersonFollowDto })
  @ApiNotFoundResponse({ description: 'Unknown person or not followed' })
  async followSettings(
    @CurrentUser() user: { id: string },
    @Param() params: PersonParamsDto,
  ): Promise<PersonFollowDto> {
    return toPersonFollowDto(await this.followService.getFollow(user.id, params.tmdbId));
  }

  @Put(':tmdbId/follow')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', NO_STORE)
  @ApiOperation({ summary: 'Follow a person or change which roles notify (auth: Bearer)' })
  @ApiOkResponse({ type: FollowPersonResponseDto })
  @ApiNotFoundResponse({ description: 'Unknown person' })
  async follow(
    @CurrentUser() user: { id: string },
    @Param() params: PersonParamsDto,
    @Body() body: FollowPersonRequestDto,
  ): Promise<FollowPersonResponseDto> {
    const follow = await this.followService.follow(user.id, params.tmdbId, body.notifyGroups);
    return { isFollowing: true, notifyGroups: follow.notifyGroups };
  }

  @Delete(':tmdbId/follow')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', NO_STORE)
  @ApiOperation({ summary: 'Unfollow a person; safe to repeat (auth: Bearer)' })
  @ApiOkResponse({ type: UnfollowPersonResponseDto })
  async unfollow(
    @CurrentUser() user: { id: string },
    @Param() params: PersonParamsDto,
  ): Promise<UnfollowPersonResponseDto> {
    await this.followService.unfollow(user.id, params.tmdbId);
    return { isFollowing: false };
  }
}
