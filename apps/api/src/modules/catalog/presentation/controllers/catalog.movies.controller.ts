import { Controller, Get, Inject, Param, Query, Res, UseFilters, UseGuards } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

import { type FastifyReply } from 'fastify';

import { CATALOG_DEFAULT_NEW_RELEASE_DAYS, CATALOG_DEFAULT_DIGITAL_DAYS } from '@/common/constants';
import { MediaType } from '@/common/enums/media-type.enum';
import { CurrentUser } from '@/modules/auth/public';
import { OptionalJwtAuthGuard } from '@/modules/auth/public';
import { CatalogUserStateEnricher } from '@/modules/catalog/application/services/catalog-userstate-enricher.service';
import { MovieDetailsService } from '@/modules/catalog/application/services/movie-details.service';
import { TitleCreditsService } from '@/modules/catalog/application/services/title-credits.service';
import { TitleStillsService } from '@/modules/catalog/application/services/title-stills.service';
import { UpcomingMoviesService } from '@/modules/catalog/application/services/upcoming-movies.service';
import {
  type IMovieRepository,
  MOVIE_REPOSITORY,
} from '@/modules/catalog/domain/repositories/movie.repository.interface';
import type { EnrichedMovieDetails } from '@/modules/catalog/domain/types';
import { CARD_LIST_CONTEXT } from '@/modules/shared/cards';
import { CardEnrichmentService } from '@/modules/shared/cards';

import { CatalogListQueryWithDaysDto } from '../dtos/catalog-list-query-with-days.dto';
import { CatalogListQueryDto } from '../dtos/catalog-list-query.dto';
import { MovieResponseDto } from '../dtos/movie-response.dto';
import { PaginatedMovieResponseDto } from '../dtos/paginated-movie-response.dto';
import { CrewResponseDto, MovieCastResponseDto } from '../dtos/title-credits.dto';
import { TitleStillsDto } from '../dtos/title-stills.dto';
import {
  PaginatedUpcomingMovieResponseDto,
  UpcomingMoviesQueryDto,
} from '../dtos/upcoming-movies.dto';
import { CatalogDomainExceptionFilter } from '../filters';
import { toCrewResponseDto, toMovieCastResponseDto } from '../mappers/title-credits.mapper';
import { PUBLIC_TITLE_CACHE_CONTROL } from '../utils/cache-control.utils';
import { buildPaginationMeta } from '../utils/pagination.utils';
import {
  applyPaginationDefaults,
  normalizeListQuery,
  resolveDaysBack,
} from '../utils/query-normalizer';

/**
 * Public movie catalog endpoints (trending, listings, upcoming, details).
 */
@ApiTags('Public: Catalog')
@UseGuards(OptionalJwtAuthGuard)
@UseFilters(CatalogDomainExceptionFilter)
@Controller('catalog/movies')
export class CatalogMoviesController {
  constructor(
    @Inject(MOVIE_REPOSITORY)
    private readonly movieRepository: IMovieRepository,
    private readonly userStateEnricher: CatalogUserStateEnricher,
    private readonly cards: CardEnrichmentService,
    private readonly movieDetailsService: MovieDetailsService,
    private readonly upcomingMoviesService: UpcomingMoviesService,
    private readonly titleCreditsService: TitleCreditsService,
    private readonly titleStillsService: TitleStillsService,
  ) {}

  @Get('trending')
  @ApiOperation({
    summary: 'Trending movies',
    description: 'Returns trending movies sorted by popularity and rating.',
  })
  @ApiOkResponse({ type: PaginatedMovieResponseDto })
  async getTrendingMovies(
    @Query() query: CatalogListQueryDto,
    @CurrentUser() user: { id: string } | null,
  ): Promise<PaginatedMovieResponseDto> {
    const normalizedQuery = applyPaginationDefaults(normalizeListQuery(query));
    const movies = await this.movieRepository.findTrending(normalizedQuery);
    const data = await this.userStateEnricher.enrichItemList(user?.id, movies);
    const withCards = this.cards.enrichCatalogItems(data, {
      context: CARD_LIST_CONTEXT.TRENDING_LIST,
    });

    return { data: withCards, meta: buildPaginationMeta(normalizedQuery, movies) };
  }

  @Get('popular')
  @ApiOperation({
    summary: 'Popular movies (Hits)',
    description: 'Returns historically popular movies. Includes classics.',
  })
  @ApiOkResponse({ type: PaginatedMovieResponseDto })
  async getPopularMovies(
    @Query() query: CatalogListQueryDto,
    @CurrentUser() user: { id: string } | null,
  ): Promise<PaginatedMovieResponseDto> {
    const normalizedQuery = applyPaginationDefaults(normalizeListQuery(query));
    const movies = await this.movieRepository.findPopular(normalizedQuery);
    const data = await this.userStateEnricher.enrichItemList(user?.id, movies);
    const withCards = this.cards.enrichCatalogItems(data, {
      context: CARD_LIST_CONTEXT.POPULAR_LIST,
    });

    return { data: withCards, meta: buildPaginationMeta(normalizedQuery, movies) };
  }

  @Get('now-playing')
  @ApiOperation({
    summary: 'Movies currently in theaters',
    description:
      'Returns movies currently playing in theaters. Data is synced from TMDB now_playing endpoint.',
  })
  @ApiOkResponse({ type: PaginatedMovieResponseDto })
  async getNowPlaying(
    @Query() query: CatalogListQueryDto,
    @CurrentUser() user?: { id: string } | null,
  ): Promise<PaginatedMovieResponseDto> {
    const normalizedQuery = applyPaginationDefaults(normalizeListQuery(query));
    const movies = await this.movieRepository.findNowPlaying(normalizedQuery);
    const data = await this.userStateEnricher.enrichItemList(user?.id, movies);
    const withCards = this.cards.enrichCatalogItems(data, {
      context: CARD_LIST_CONTEXT.IN_THEATERS_LIST,
    });

    return { data: withCards, meta: buildPaginationMeta(normalizedQuery, movies) };
  }

  @Get('new-releases')
  @ApiOperation({
    summary: 'Movies recently released in theaters',
    description:
      'Returns movies with theatrical release in the specified period, sorted by popularity.',
  })
  @ApiOkResponse({ type: PaginatedMovieResponseDto })
  async getNewReleases(
    @Query() query: CatalogListQueryWithDaysDto,
    @CurrentUser() user?: { id: string } | null,
  ): Promise<PaginatedMovieResponseDto> {
    const normalizedQuery = applyPaginationDefaults(normalizeListQuery(query));
    const daysBack = resolveDaysBack(normalizedQuery.daysBack, CATALOG_DEFAULT_NEW_RELEASE_DAYS);
    const movies = await this.movieRepository.findNewReleases({ ...normalizedQuery, daysBack });
    const data = await this.userStateEnricher.enrichItemList(user?.id, movies);
    const withCards = this.cards.enrichCatalogItems(data, {
      context: CARD_LIST_CONTEXT.NEW_RELEASES_LIST,
    });

    return { data: withCards, meta: buildPaginationMeta(normalizedQuery, movies) };
  }

  @Get('new-on-digital')
  @ApiOperation({
    summary: 'Movies recently released on digital platforms',
    description: 'Returns movies with digital release in the last 14 days, sorted by popularity.',
  })
  @ApiOkResponse({ type: PaginatedMovieResponseDto })
  async getNewOnDigital(
    @Query() query: CatalogListQueryWithDaysDto,
    @CurrentUser() user?: { id: string } | null,
  ): Promise<PaginatedMovieResponseDto> {
    const normalizedQuery = applyPaginationDefaults(normalizeListQuery(query));
    const daysBack = resolveDaysBack(normalizedQuery.daysBack, CATALOG_DEFAULT_DIGITAL_DAYS);
    const movies = await this.movieRepository.findNewOnDigital({ ...normalizedQuery, daysBack });
    const data = await this.userStateEnricher.enrichItemList(user?.id, movies);
    const withCards = this.cards.enrichCatalogItems(data, {
      context: CARD_LIST_CONTEXT.NEW_ON_STREAMING_LIST,
    });

    return { data: withCards, meta: buildPaginationMeta(normalizedQuery, movies) };
  }

  @Get('upcoming')
  @ApiOperation({
    summary: 'Upcoming movies',
    description:
      'Returns movies eligible for the upcoming surface that release between today and today + days, sorted by TMDB popularity.',
  })
  @ApiOkResponse({ type: PaginatedUpcomingMovieResponseDto })
  async getUpcoming(
    @Query() query: UpcomingMoviesQueryDto,
    @CurrentUser() user?: { id: string } | null,
  ): Promise<PaginatedUpcomingMovieResponseDto> {
    const movies = await this.upcomingMoviesService.findUpcoming(query);
    const data = await this.userStateEnricher.enrichItemList(user?.id, movies);
    const withCards = this.cards.enrichCatalogItems(data, {
      context: CARD_LIST_CONTEXT.DEFAULT,
    });

    return { data: withCards, meta: buildPaginationMeta(query, movies) };
  }

  @Get(':slug')
  @ApiOperation({
    summary: 'Get movie details by slug',
    description: 'Returns full movie details including genres and stats.',
  })
  @ApiOkResponse({ type: MovieResponseDto })
  async getMovieBySlug(
    @Param('slug') slug: string,
    @CurrentUser() user?: { id: string } | null,
  ): Promise<EnrichedMovieDetails> {
    return this.movieDetailsService.getBySlug(slug, user?.id);
  }

  @Get(':slug/stills')
  @ApiOperation({
    summary: 'Stills of a movie',
    description:
      'Every still without text in one response, up to 240. Hidden stills are left out. Public and identical for every viewer.',
  })
  @ApiOkResponse({ type: TitleStillsDto })
  @ApiNotFoundResponse({ description: 'Movie not found, not ready or deleted' })
  async getMovieStills(
    @Param('slug') slug: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<TitleStillsDto> {
    const stills = await this.titleStillsService.getStills(MediaType.MOVIE, slug);
    reply.header('Cache-Control', PUBLIC_TITLE_CACHE_CONTROL);
    return stills;
  }

  @Get(':slug/cast')
  @ApiOperation({
    summary: 'Full cast of a movie',
    description:
      'Every cast member in one response, grouped into main (first ten by billing) and other. Public and identical for every viewer.',
  })
  @ApiOkResponse({ type: MovieCastResponseDto })
  @ApiNotFoundResponse({ description: 'Movie not found, not ready or deleted' })
  async getMovieCast(
    @Param('slug') slug: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<MovieCastResponseDto> {
    const page = toMovieCastResponseDto(await this.titleCreditsService.getMovieCast(slug));
    reply.header('Cache-Control', PUBLIC_TITLE_CACHE_CONTROL);
    return page;
  }

  @Get(':slug/crew')
  @ApiOperation({
    summary: 'Full crew of a movie',
    description:
      'Every crew member in one response: key people, producers, then other departments. Jobs and departments are stable codes. Public and identical for every viewer.',
  })
  @ApiOkResponse({ type: CrewResponseDto })
  @ApiNotFoundResponse({ description: 'Movie not found, not ready or deleted' })
  async getMovieCrew(
    @Param('slug') slug: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<CrewResponseDto> {
    const page = toCrewResponseDto(await this.titleCreditsService.getCrew(MediaType.MOVIE, slug));
    reply.header('Cache-Control', PUBLIC_TITLE_CACHE_CONTROL);
    return page;
  }
}
