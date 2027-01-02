import {
  BadRequestException,
  Controller,
  DefaultValuePipe,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Res,
  UnauthorizedException,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiAcceptedResponse,
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { type FastifyReply } from 'fastify';

import { CATALOG_DEFAULT_CALENDAR_DAYS, CATALOG_MAX_CALENDAR_DAYS } from '@/common/constants';
import { MediaType } from '@/common/enums/media-type.enum';
import { CurrentUser } from '@/modules/auth/public';
import { JwtAuthGuard } from '@/modules/auth/public';
import { OptionalJwtAuthGuard } from '@/modules/auth/public';
import { AnticipatedShowsService } from '@/modules/catalog/application/services/anticipated-shows.service';
import { CatalogUserStateEnricher } from '@/modules/catalog/application/services/catalog-userstate-enricher.service';
import { ShowDetailsService } from '@/modules/catalog/application/services/show-details.service';
import { ShowSyncService } from '@/modules/catalog/application/services/show-sync.service';
import { ShowsCalendarService } from '@/modules/catalog/application/services/shows-calendar.service';
import { TitleCreditsService } from '@/modules/catalog/application/services/title-credits.service';
import { TitleStillsService } from '@/modules/catalog/application/services/title-stills.service';
import {
  type IShowRepository,
  SHOW_REPOSITORY,
} from '@/modules/catalog/domain/repositories/show.repository.interface';
import { CARD_LIST_CONTEXT } from '@/modules/shared/cards';
import { CardEnrichmentService } from '@/modules/shared/cards';

import {
  AnticipatedShowsQueryDto,
  AnticipatedShowsResponseDto,
} from '../dtos/anticipated-shows.dto';
import { CalendarResponseDto } from '../dtos/calendar-response.dto';
import { NewEpisodesQueryDto } from '../dtos/new-episodes-query.dto';
import { NewEpisodesResponseDto } from '../dtos/new-episodes-response.dto';
import { SeasonOverviewsParamsDto } from '../dtos/season-overviews-params.dto';
import { EpisodeOverviewDto, ShowResponseDto } from '../dtos/show-response.dto';
import { SyncRequestResponseDto } from '../dtos/sync-request-response.dto';
import { CrewResponseDto, ShowCastResponseDto } from '../dtos/title-credits.dto';
import { TitleStillsDto } from '../dtos/title-stills.dto';
import { TrendingShowsQueryDto, TrendingShowsResponseDto } from '../dtos/trending.dto';
import { CatalogDomainExceptionFilter } from '../filters';
import { toCrewResponseDto, toShowCastResponseDto } from '../mappers/title-credits.mapper';
import { PUBLIC_TITLE_CACHE_CONTROL } from '../utils/cache-control.utils';
import { groupEpisodesByDate } from '../utils/calendar.utils';
import { buildPaginationMeta } from '../utils/pagination.utils';
import { applyPaginationDefaults, normalizeListQuery } from '../utils/query-normalizer';

/**
 * Public show catalog endpoints (trending, calendar, details).
 */
@ApiTags('Public: Catalog')
@UseGuards(OptionalJwtAuthGuard)
@UseFilters(CatalogDomainExceptionFilter)
@Controller('catalog/shows')
export class CatalogShowsController {
  constructor(
    @Inject(SHOW_REPOSITORY)
    private readonly showRepository: IShowRepository,
    private readonly userStateEnricher: CatalogUserStateEnricher,
    private readonly cards: CardEnrichmentService,
    private readonly showDetailsService: ShowDetailsService,
    private readonly showsCalendarService: ShowsCalendarService,
    private readonly showSyncService: ShowSyncService,
    private readonly anticipatedShowsService: AnticipatedShowsService,
    private readonly titleCreditsService: TitleCreditsService,
    private readonly titleStillsService: TitleStillsService,
  ) {}

  @Get('trending')
  @ApiOperation({
    summary: 'Trending TV shows',
    description: 'Returns trending shows sorted by popularity and rating.',
  })
  @ApiOkResponse({ type: TrendingShowsResponseDto })
  async getTrendingShows(
    @Query() query: TrendingShowsQueryDto,
    @CurrentUser() user: { id: string } | null,
  ): Promise<TrendingShowsResponseDto> {
    const normalizedQuery = applyPaginationDefaults(normalizeListQuery(query));
    const shows = await this.showRepository.findTrending(normalizedQuery);
    const data = await this.userStateEnricher.enrichItemList(user?.id, shows);
    const withCards = this.cards.enrichCatalogItems(data, {
      context: CARD_LIST_CONTEXT.TRENDING_LIST,
    });

    return {
      data: withCards,
      meta: buildPaginationMeta(normalizedQuery, shows),
    };
  }

  @Get('popular')
  @ApiOperation({
    summary: 'Popular TV shows (Hits)',
    description: 'Returns historically popular shows. Includes classics.',
  })
  @ApiOkResponse({ type: TrendingShowsResponseDto })
  async getPopularShows(
    @Query() query: TrendingShowsQueryDto,
    @CurrentUser() user: { id: string } | null,
  ): Promise<TrendingShowsResponseDto> {
    const normalizedQuery = applyPaginationDefaults(normalizeListQuery(query));
    const shows = await this.showRepository.findPopular(normalizedQuery);
    const data = await this.userStateEnricher.enrichItemList(user?.id, shows);
    const withCards = this.cards.enrichCatalogItems(data, {
      context: CARD_LIST_CONTEXT.POPULAR_LIST,
    });

    return {
      data: withCards,
      meta: buildPaginationMeta(normalizedQuery, shows),
    };
  }

  @Get('anticipated')
  @ApiOperation({
    summary: 'Most anticipated show premieres',
    description:
      'Returns shows from the latest Trakt anticipated snapshot on at least 1000 lists that premiere within the next 90 days, have a poster and are eligible for the upcoming surface, ordered by premiere date.',
  })
  @ApiOkResponse({ type: AnticipatedShowsResponseDto })
  async getAnticipated(
    @Query() query: AnticipatedShowsQueryDto,
  ): Promise<AnticipatedShowsResponseDto> {
    return { data: await this.anticipatedShowsService.findAnticipated(query.limit) };
  }

  @Get('new-episodes')
  @ApiOperation({
    summary: 'Shows with new episodes',
    description:
      'Returns shows that have aired new episodes recently. One entry per show with the latest episode.',
  })
  @ApiOkResponse({ type: NewEpisodesResponseDto })
  async getNewEpisodes(@Query() query: NewEpisodesQueryDto): Promise<NewEpisodesResponseDto> {
    const episodes = await this.showRepository.findNewEpisodes(query.days, query.limit);
    return { data: episodes };
  }

  @Get('calendar')
  @ApiOperation({
    summary: 'Global release calendar for TV shows',
    description: 'Returns episodes airing within the specified date range. Groups episodes by day.',
  })
  @ApiQuery({
    name: 'startDate',
    required: false,
    type: String,
    description: 'Start date (ISO string). Default: today.',
  })
  @ApiQuery({
    name: 'days',
    required: false,
    type: Number,
    description: 'Number of days to include (default: 7).',
  })
  @ApiQuery({
    name: 'personalized',
    required: false,
    enum: ['true', 'false'],
    description:
      'When true, returns only episodes from shows the authenticated user is currently watching and premieres of shows they saved to watch later.',
  })
  @ApiOkResponse({ type: CalendarResponseDto })
  @ApiBadRequestResponse({
    description: `Invalid query parameters (days must be <= ${CATALOG_MAX_CALENDAR_DAYS}; personalized must be 'true' or 'false')`,
  })
  @ApiUnauthorizedResponse({
    description: 'Authentication required for personalized calendar',
  })
  async getCalendar(
    @Query('startDate') startDateString?: string,
    @Query('days', new DefaultValuePipe(CATALOG_DEFAULT_CALENDAR_DAYS), ParseIntPipe)
    days?: number,
    @Query('personalized') personalized?: string,
    @CurrentUser() user?: { id: string } | null,
  ): Promise<CalendarResponseDto> {
    const start = startDateString ? new Date(startDateString) : new Date();
    if (startDateString && Number.isNaN(start.getTime())) {
      throw new BadRequestException('startDate must be a valid ISO date string');
    }
    // Normalize to start of day (UTC) so today's episodes are not filtered out as the day progresses
    start.setUTCHours(0, 0, 0, 0);

    const end = new Date(start);
    const daysToAdd =
      typeof days === 'number' && !Number.isNaN(days) ? days : CATALOG_DEFAULT_CALENDAR_DAYS;

    if (daysToAdd < 0) {
      throw new BadRequestException('days must be greater than or equal to 0');
    }
    if (daysToAdd > CATALOG_MAX_CALENDAR_DAYS) {
      throw new BadRequestException(
        `days must be less than or equal to ${CATALOG_MAX_CALENDAR_DAYS}`,
      );
    }
    end.setDate(end.getDate() + daysToAdd);

    if (personalized !== undefined && personalized !== 'true' && personalized !== 'false') {
      throw new BadRequestException("personalized must be 'true' or 'false'");
    }

    const isPersonalized = personalized === 'true';

    if (isPersonalized && !user) {
      throw new UnauthorizedException('Authentication required for personalized calendar');
    }

    const viewerOptions = user ? { viewerId: user.id, personalized: isPersonalized } : {};

    const [episodes, watchingShowsCount] = await Promise.all([
      this.showRepository.findEpisodesByDateRange(start, end, viewerOptions),
      user && isPersonalized ? this.showsCalendarService.getWatchingShowsCount(user.id) : undefined,
    ]);

    const grouped = groupEpisodesByDate(episodes);

    return {
      startDate: start.toISOString(),
      endDate: end.toISOString(),
      days: grouped,
      ...(isPersonalized ? { watchingShowsCount } : {}),
    };
  }

  @Get(':slug')
  @ApiOperation({
    summary: 'Get show details by slug',
    description: 'Returns full show details including seasons list.',
  })
  @ApiOkResponse({ type: ShowResponseDto })
  async getShowBySlug(@Param('slug') slug: string, @CurrentUser() user?: { id: string } | null) {
    return this.showDetailsService.getBySlug(slug, user?.id);
  }

  @Get(':slug/seasons/:seasonNumber/overviews')
  @ApiOperation({
    summary: 'Get episode overviews of one season',
    description:
      'Returns the stored overview of each episode in the season, loaded when a viewer opens an episode.',
  })
  @ApiOkResponse({ type: [EpisodeOverviewDto] })
  async getSeasonOverviews(@Param() params: SeasonOverviewsParamsDto) {
    return this.showDetailsService.getSeasonOverviews(params.slug, params.seasonNumber);
  }

  @Get(':slug/stills')
  @ApiOperation({
    summary: 'Stills of a show',
    description:
      'Every still without text in one response, up to 240. Hidden stills are left out. Public and identical for every viewer.',
  })
  @ApiOkResponse({ type: TitleStillsDto })
  @ApiNotFoundResponse({ description: 'Show not found, not ready or deleted' })
  async getShowStills(
    @Param('slug') slug: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<TitleStillsDto> {
    const stills = await this.titleStillsService.getStills(MediaType.SHOW, slug);
    reply.header('Cache-Control', PUBLIC_TITLE_CACHE_CONTROL);
    return stills;
  }

  @Get(':slug/cast')
  @ApiOperation({
    summary: 'Full cast of a show',
    description:
      'Every cast member in one response: main (in at least half of the episodes, or the first eight by billing for an anthology), recurring (5+ episodes) and guest. Public and identical for every viewer.',
  })
  @ApiOkResponse({ type: ShowCastResponseDto })
  @ApiNotFoundResponse({ description: 'Show not found, not ready or deleted' })
  async getShowCast(
    @Param('slug') slug: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<ShowCastResponseDto> {
    const page = toShowCastResponseDto(await this.titleCreditsService.getShowCast(slug));
    reply.header('Cache-Control', PUBLIC_TITLE_CACHE_CONTROL);
    return page;
  }

  @Get(':slug/crew')
  @ApiOperation({
    summary: 'Full crew of a show',
    description:
      'Every crew member in one response: key people, producers, then other departments, with episode counts per job. Jobs and departments are stable codes. Public and identical for every viewer.',
  })
  @ApiOkResponse({ type: CrewResponseDto })
  @ApiNotFoundResponse({ description: 'Show not found, not ready or deleted' })
  async getShowCrew(
    @Param('slug') slug: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<CrewResponseDto> {
    const page = toCrewResponseDto(await this.titleCreditsService.getCrew(MediaType.SHOW, slug));
    reply.header('Cache-Control', PUBLIC_TITLE_CACHE_CONTROL);
    return page;
  }

  @Post(':slug/sync')
  @HttpCode(HttpStatus.ACCEPTED)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Throttle({ strict: { limit: 5, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Request metadata refresh for a show',
    description:
      'Queues a full metadata re-sync from TMDB/TVMaze. Rate-limited to once per 7 days per show globally; 5 requests per minute per user.',
  })
  @ApiAcceptedResponse({ type: SyncRequestResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  async requestShowSync(@Param('slug') slug: string): Promise<SyncRequestResponseDto> {
    return this.showSyncService.requestSync(slug);
  }
}
