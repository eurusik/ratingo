import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';

import IORedis from 'ioredis';

import { buildRedisConnectionOptions } from '@/common/infrastructure/redis/redis-connection';
import { apiOnly, workerOnly } from '@/common/runtime/app-role';
import peopleStubsConfig from '@/config/people-stubs.config';
import schedulerConfig from '@/config/scheduler.config';

import { EntityDocsModule } from '../entity-docs/public';
import { FixesModule } from '../fixes/fixes.module';
import { HERO_REPOSITORY } from '../home/public';
import { CardsModule } from '../shared/cards/cards.module';
import {
  BACKFILL_QUEUE,
  DEFAULT_INGESTION_JOB_OPTIONS,
  INGESTION_QUEUE,
} from '../shared/contracts';
import { VerdictModule } from '../shared/verdict/verdict.module';
import { TmdbModule } from '../tmdb/tmdb.module';
import { UserMediaModule } from '../user-media/user-media.module';

import { AnticipatedShowsService } from './application/services/anticipated-shows.service';
import { CatalogCalendarService } from './application/services/catalog-calendar.service';
import { CatalogImportService } from './application/services/catalog-import.service';
import { CatalogSearchService } from './application/services/catalog-search.service';
import { CatalogSitemapService } from './application/services/catalog-sitemap.service';
import { CatalogUserStateEnricher } from './application/services/catalog-userstate-enricher.service';
import { MovieDetailsService } from './application/services/movie-details.service';
import { ShowDetailsService } from './application/services/show-details.service';
import { ShowSyncService } from './application/services/show-sync.service';
import { ShowsCalendarService } from './application/services/shows-calendar.service';
import { StuckImportsSweep } from './application/services/stuck-imports-sweep.service';
import { TitleCreditsService } from './application/services/title-credits.service';
import { TitleResolutionService } from './application/services/title-resolution.service';
import { TitleStillsService } from './application/services/title-stills.service';
import { UpcomingMoviesService } from './application/services/upcoming-movies.service';
import { StuckImportsScheduler } from './application/stuck-imports.scheduler';
import { COOLDOWN_GATE_PORT } from './domain/ports/cooldown-gate.port';
import { CREDITS_STUB_SHADOW_METRICS_PORT } from './domain/ports/credits-stub-shadow-metrics.port';
import { IMPORT_JOB_PORT } from './domain/ports/import-job.port';
import { MEDIA_METADATA_PORT } from './domain/ports/media-metadata.port';
import { STUCK_IMPORTS_SWEEP } from './domain/ports/stuck-imports-sweep.port';
import { TITLE_MATCH_PORT } from './domain/ports/title-match.port';
import { USER_STATE_PROVIDER } from './domain/ports/user-state-provider.port';
import { WATCHING_SHOWS_COUNT_PORT } from './domain/ports/watching-shows-count.port';
import { GENRE_REPOSITORY } from './domain/repositories/genre.repository.interface';
import { MEDIA_CREDITS_REPOSITORY } from './domain/repositories/media-credits.repository.interface';
import { MEDIA_REPOSITORY } from './domain/repositories/media.repository.interface';
import { MOVIE_REPOSITORY } from './domain/repositories/movie.repository.interface';
import { PROVIDERS_REPOSITORY } from './domain/repositories/providers.repository.interface';
import { SHOW_REPOSITORY } from './domain/repositories/show.repository.interface';
import { SITEMAP_REPOSITORY } from './domain/repositories/sitemap.repository.interface';
import { TITLE_LOOKUP_REPOSITORY } from './domain/repositories/title-lookup.repository.interface';
import { TITLE_STILLS_REPOSITORY } from './domain/repositories/title-stills.repository.interface';
import { BullMQImportJobAdapter } from './infrastructure/adapters/bullmq-import-job.adapter';
import { HeroRepositoryAdapter } from './infrastructure/adapters/hero.repository.adapter';
import {
  COOLDOWN_REDIS_CLIENT,
  RedisCooldownGateAdapter,
} from './infrastructure/adapters/redis-cooldown-gate.adapter';
import { TmdbMetadataAdapter } from './infrastructure/adapters/tmdb-metadata.adapter';
import { UserStateAdapter } from './infrastructure/adapters/user-state.adapter';
import { OtelCreditsStubShadowMetricsAdapter } from './infrastructure/metrics/otel-credits-stub-shadow-metrics.adapter';
import { AnticipatedShowsQuery } from './infrastructure/queries/anticipated-shows.query';
import { CalendarEpisodesQuery } from './infrastructure/queries/calendar-episodes.query';
import { CalendarMoviesQuery } from './infrastructure/queries/calendar-movies.query';
import { HeroMediaQuery } from './infrastructure/queries/hero-media.query';
import { MediaSearchQuery } from './infrastructure/queries/media-search.query';
import { MediaStubUpsertQuery } from './infrastructure/queries/media-stub-upsert.query';
import { MediaSyncCandidatesQuery } from './infrastructure/queries/media-sync-candidates.query';
import { MediaUpsertQuery } from './infrastructure/queries/media-upsert.query';
import { MovieDetailsQuery } from './infrastructure/queries/movie-details.query';
import { MovieListingsQuery } from './infrastructure/queries/movie-listings.query';
import { NewEpisodesQuery } from './infrastructure/queries/new-episodes.query';
import { PopularMoviesQuery } from './infrastructure/queries/popular-movies.query';
import { PopularShowsQuery } from './infrastructure/queries/popular-shows.query';
import { ProvidersQuery } from './infrastructure/queries/providers.query';
import { SeasonOverviewsQuery } from './infrastructure/queries/season-overviews.query';
import {
  CREDITED_PEOPLE_SHADOW_RANDOM,
  CreditedPeopleStubShadow,
} from './infrastructure/queries/shared/credited-people-stub.shadow';
import { CreditedPeopleQuery } from './infrastructure/queries/shared/credited-people.query';
import { GenreQuery } from './infrastructure/queries/shared/genre.query';
import { RecentRatersQuery } from './infrastructure/queries/shared/recent-raters.query';
import { TitleCreditsSummaryQuery } from './infrastructure/queries/shared/title-credits-summary.query';
import { WatchOffersQuery } from './infrastructure/queries/shared/watch-offers.query';
import { ShowDetailsQuery } from './infrastructure/queries/show-details.query';
import { TitleMatchQuery } from './infrastructure/queries/title-match.query';
import { TrendingMoviesQuery } from './infrastructure/queries/trending-movies.query';
import { TrendingShowsQuery } from './infrastructure/queries/trending-shows.query';
import { UpcomingMoviesQuery } from './infrastructure/queries/upcoming-movies.query';
import { WatchingNowMediaQuery } from './infrastructure/queries/watching-now-media.query';
import { WatchingShowsCountQuery } from './infrastructure/queries/watching-shows-count.query';
import { DrizzleGenreRepository } from './infrastructure/repositories/drizzle-genre.repository';
import { DrizzleMediaCreditsRepository } from './infrastructure/repositories/drizzle-media-credits.repository';
import { DrizzleMediaRepository } from './infrastructure/repositories/drizzle-media.repository';
import { DrizzleMovieRepository } from './infrastructure/repositories/drizzle-movie.repository';
import { DrizzleShowRepository } from './infrastructure/repositories/drizzle-show.repository';
import { DrizzleSitemapRepository } from './infrastructure/repositories/drizzle-sitemap.repository';
import { DrizzleTitleLookupRepository } from './infrastructure/repositories/drizzle-title-lookup.repository';
import { DrizzleTitleStillsRepository } from './infrastructure/repositories/drizzle-title-stills.repository';
import { DrizzleProvidersRepository } from './infrastructure/repositories/providers.repository';
import { CatalogCalendarController } from './presentation/controllers/catalog.calendar.controller';
import { CatalogMoviesController } from './presentation/controllers/catalog.movies.controller';
import { CatalogProvidersController } from './presentation/controllers/catalog.providers.controller';
import { CatalogSearchController } from './presentation/controllers/catalog.search.controller';
import { CatalogShowsController } from './presentation/controllers/catalog.shows.controller';
import { CatalogSitemapController } from './presentation/controllers/catalog.sitemap.controller';

/**
 * Catalog module.
 */
@Module({
  imports: [
    TmdbModule,
    UserMediaModule,
    CardsModule,
    VerdictModule,
    FixesModule,
    EntityDocsModule,
    ConfigModule.forFeature(schedulerConfig),
    ConfigModule.forFeature(peopleStubsConfig),
    BullModule.registerQueue({
      name: INGESTION_QUEUE,
      defaultJobOptions: DEFAULT_INGESTION_JOB_OPTIONS,
    }),
    BullModule.registerQueue({
      name: BACKFILL_QUEUE,
      defaultJobOptions: {
        ...DEFAULT_INGESTION_JOB_OPTIONS,
        removeOnComplete: { age: 3600, count: 1000 },
      },
    }),
  ],
  controllers: apiOnly(
    CatalogMoviesController,
    CatalogCalendarController,
    CatalogShowsController,
    CatalogSearchController,
    CatalogProvidersController,
    CatalogSitemapController,
  ),
  providers: [
    CatalogSearchService,
    CatalogImportService,
    { provide: STUCK_IMPORTS_SWEEP, useClass: StuckImportsSweep },
    TitleResolutionService,
    { provide: TITLE_LOOKUP_REPOSITORY, useClass: DrizzleTitleLookupRepository },
    ...workerOnly(StuckImportsScheduler),
    CatalogSitemapService,
    CatalogUserStateEnricher,
    MovieDetailsService,
    TitleCreditsService,
    TitleStillsService,
    ShowDetailsService,
    ShowsCalendarService,
    CatalogCalendarService,
    UpcomingMoviesService,
    AnticipatedShowsService,
    ShowSyncService,
    // Redis client for sync cooldown gate (7-day TTL per show)
    {
      provide: COOLDOWN_REDIS_CLIENT,
      useFactory: (config: ConfigService) => new IORedis(buildRedisConnectionOptions(config)),
      inject: [ConfigService],
    },
    {
      provide: COOLDOWN_GATE_PORT,
      useClass: RedisCooldownGateAdapter,
    },
    // Query Objects - Shows
    TrendingShowsQuery,
    PopularShowsQuery,
    ShowDetailsQuery,
    SeasonOverviewsQuery,
    CalendarEpisodesQuery,
    NewEpisodesQuery,
    AnticipatedShowsQuery,
    {
      provide: WATCHING_SHOWS_COUNT_PORT,
      useClass: WatchingShowsCountQuery,
    },

    // Query Objects - Movies
    MovieDetailsQuery,
    TrendingMoviesQuery,
    PopularMoviesQuery,
    MovieListingsQuery,
    UpcomingMoviesQuery,
    CalendarMoviesQuery,

    // Query Objects - Mixed Media
    HeroMediaQuery,
    WatchingNowMediaQuery,
    MediaStubUpsertQuery,
    MediaUpsertQuery,
    MediaSearchQuery,
    MediaSyncCandidatesQuery,

    // Query Objects - Shared
    GenreQuery,
    WatchOffersQuery,
    RecentRatersQuery,
    { provide: CREDITS_STUB_SHADOW_METRICS_PORT, useClass: OtelCreditsStubShadowMetricsAdapter },
    { provide: CREDITED_PEOPLE_SHADOW_RANDOM, useValue: Math.random },
    CreditedPeopleStubShadow,
    CreditedPeopleQuery,
    TitleCreditsSummaryQuery,
    ProvidersQuery,

    // Repositories
    {
      provide: GENRE_REPOSITORY,
      useClass: DrizzleGenreRepository,
    },
    {
      provide: MEDIA_CREDITS_REPOSITORY,
      useClass: DrizzleMediaCreditsRepository,
    },
    {
      provide: TITLE_STILLS_REPOSITORY,
      useClass: DrizzleTitleStillsRepository,
    },
    {
      provide: MEDIA_REPOSITORY,
      useClass: DrizzleMediaRepository,
    },
    {
      provide: SHOW_REPOSITORY,
      useClass: DrizzleShowRepository,
    },
    {
      provide: MOVIE_REPOSITORY,
      useClass: DrizzleMovieRepository,
    },
    {
      provide: PROVIDERS_REPOSITORY,
      useClass: DrizzleProvidersRepository,
    },
    {
      provide: SITEMAP_REPOSITORY,
      useClass: DrizzleSitemapRepository,
    },
    // Adapters
    {
      provide: IMPORT_JOB_PORT,
      useClass: BullMQImportJobAdapter,
    },
    {
      provide: MEDIA_METADATA_PORT,
      useClass: TmdbMetadataAdapter,
    },
    {
      provide: TITLE_MATCH_PORT,
      useClass: TitleMatchQuery,
    },
    {
      provide: USER_STATE_PROVIDER,
      useClass: UserStateAdapter,
    },
    {
      provide: HERO_REPOSITORY,
      useClass: HeroRepositoryAdapter,
    },
  ],
  exports: [
    STUCK_IMPORTS_SWEEP,
    MEDIA_REPOSITORY,
    MEDIA_CREDITS_REPOSITORY,
    TITLE_STILLS_REPOSITORY,
    SHOW_REPOSITORY,
    GENRE_REPOSITORY,
    MOVIE_REPOSITORY,
    HERO_REPOSITORY,
  ],
})
export class CatalogModule {}
