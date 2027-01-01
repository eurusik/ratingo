import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import { MediaType } from '@/common/enums/media-type.enum';
import { errorMessage, toError } from '@/common/utils/error.utils';
import {
  generateSlug,
  type IMediaRepository,
  MEDIA_REPOSITORY,
  type ITitleStillsStore,
  type MediaUpsertOptions,
  TITLE_STILLS_REPOSITORY,
} from '@/modules/catalog/public';
import {
  type ICatalogPolicyEvaluator,
  CATALOG_POLICY_EVALUATOR,
  classifyContent,
  EvaluationContext,
} from '@/modules/catalog-policy/public';
import { MediaSyncedEvent } from '@/modules/ingestion/domain/events/media-synced.event';
import { type NormalizedMedia } from '@/modules/ingestion/domain/models/normalized-media.model';
import {
  AGGREGATED_RATINGS_PORT,
  type AggregatedRatingsPort,
} from '@/modules/ingestion/domain/ports/aggregated-ratings.port';
import { NormalizationService } from '@/modules/provider/public';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import { TitleRefreshOutcome, type TitleRefreshOutcomeType } from '@/modules/shared/contracts';
import { ScoreCalculatorService } from '@/modules/shared/score-calculator';
import { TmdbAdapter } from '@/modules/tmdb/public';
import { type TraktRatingsPort, TRAKT_RATINGS_PORT } from '@/modules/trakt/public';

import {
  isAwaitingRelease,
  isShowAwaitingPremiere,
  isUnreleasedMovie,
} from '../helpers/release-timing';

import { EnglishTitleService } from './english-title.service';
import { EpisodeMergeService } from './episode-merge.service';
import { TvMazeScheduleService } from './tvmaze-schedule.service';

// Score display multiplier (0-1 to 0-100)
const SCORE_PERCENT_MULTIPLIER = 100;

interface SyncOptions {
  trending?: { score: number; rank: number };
  jobId?: string;
  upsertOptions?: MediaUpsertOptions;
}

/**
 * Result of checking if media exists.
 */
export interface ExistingMediaResult {
  id: string;
  type: MediaType;
  slug: string;
  ingestionStatus: IngestionStatus;
}

/**
 * Result of creating a media stub for ingestion.
 */
export interface MediaStubResult {
  id: string;
  slug: string;
  title: string;
}

/**
 * Orchestrates media sync from multiple external sources.
 *
 * Fetches data from TMDB, Trakt, OMDb, TVMaze, merges metadata,
 * calculates Ratingo scores, and persists to database.
 *
 * Pipeline: fetchBaseMedia → enrichWithTvMaze → enrichWithTmdbEpisodes (fallback) →
 * episodeMerge → attachExternalRatings → applyTrending → calculateScores → classifyMedia → persist → evaluateCatalog
 */
@Injectable()
export class SyncMediaService {
  private readonly logger = new Logger(SyncMediaService.name);

  constructor(
    private readonly tmdbAdapter: TmdbAdapter,
    @Inject(TRAKT_RATINGS_PORT)
    private readonly traktRatingsAdapter: TraktRatingsPort,
    @Inject(AGGREGATED_RATINGS_PORT)
    private readonly aggregatedRatings: AggregatedRatingsPort,
    private readonly tvMazeSchedule: TvMazeScheduleService,
    private readonly episodeMerge: EpisodeMergeService,
    private readonly englishTitles: EnglishTitleService,
    private readonly scoreCalculator: ScoreCalculatorService,
    private readonly normalizationService: NormalizationService,
    private readonly eventEmitter: EventEmitter2,

    @Inject(MEDIA_REPOSITORY)
    private readonly mediaRepository: IMediaRepository,

    @Inject(TITLE_STILLS_REPOSITORY)
    private readonly titleStills: ITitleStillsStore,

    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,

    @Optional()
    @Inject(CATALOG_POLICY_EVALUATOR)
    private readonly catalogEvaluator?: ICatalogPolicyEvaluator,
  ) {}

  /**
   * Syncs a movie by TMDB ID.
   *
   * @param tmdbId - TMDB movie ID
   * @param trending - Optional trending score and rank
   * @param jobId - Optional job ID for log correlation
   */
  public async syncMovie(
    tmdbId: number,
    trending?: { score: number; rank: number },
    jobId?: string,
  ): Promise<void> {
    await this.processMedia(tmdbId, MediaType.MOVIE, { trending, jobId });
  }

  /**
   * Syncs a show by TMDB ID.
   *
   * @param tmdbId - TMDB show ID
   * @param trending - Optional trending score and rank
   * @param jobId - Optional job ID for log correlation
   */
  public async syncShow(
    tmdbId: number,
    trending?: { score: number; rank: number },
    jobId?: string,
  ): Promise<void> {
    await this.processMedia(tmdbId, MediaType.SHOW, { trending, jobId });
  }

  public async refreshMedia(
    tmdbId: number,
    type: MediaType,
    jobId?: string,
  ): Promise<TitleRefreshOutcomeType> {
    return this.processMedia(tmdbId, type, {
      jobId,
      upsertOptions: { keepsEpisodesAiredBy: this.clock.now() },
    });
  }

  /**
   * Fetches trending media from TMDB.
   *
   * @param page - Page number (1-based)
   * @param type - Optional media type filter
   * @returns Trending items with TMDB IDs
   */
  public async getTrending(page = 1, type?: MediaType) {
    return this.tmdbAdapter.getTrending(page, type);
  }

  // ============================================================
  // PIPELINE ORCHESTRATOR
  // ============================================================

  /** Orchestrates all sync pipeline steps. */
  private async processMedia(
    tmdbId: number,
    type: MediaType,
    { trending, jobId, upsertOptions }: SyncOptions,
  ): Promise<TitleRefreshOutcomeType> {
    const logPrefix = `[${type}:${tmdbId}${jobId ? ` job:${jobId}` : ''}]`;
    this.logger.debug(`${logPrefix} Syncing...`);

    try {
      // Conditional: a READY item stays READY during re-sync (public queries require READY,
      // flipping to IMPORTING would hide the item for the whole job duration).
      await this.mediaRepository.updateIngestionStatus(tmdbId, type, IngestionStatus.IMPORTING, {
        preserveReady: true,
      });

      // Step 1: Fetch base metadata
      const baseMedia = await this.fetchBaseMedia(tmdbId, type, logPrefix);
      if (!baseMedia) return TitleRefreshOutcome.NOT_ON_SOURCE;

      // Step 2: Enrich with TVMaze (shows only)
      const withTvMaze = await this.enrichWithTvMaze(baseMedia, type);

      // Step 2b: TMDB episode fallback (when TVMaze has no data)
      const enrichedMedia = await this.enrichWithTmdbEpisodes(withTvMaze, type, logPrefix);
      const merged = await this.episodeMerge.merge(enrichedMedia, type);

      // Step 3: Attach external ratings
      const withRatings = await this.attachExternalRatings(merged.media, tmdbId, type);

      // Step 3b: Fill score inputs missing from failed/empty external sources with stored values
      const withStoredRatings = await this.fillMissingScoreInputsFromStored(
        withRatings,
        tmdbId,
        type,
        logPrefix,
      );

      // Step 4: Apply trending data
      const withTrending = this.applyTrending(withStoredRatings, trending);

      // Step 5: Calculate scores
      const scored = this.calculateScores(withTrending);

      // Step 6: Classify content
      const classified = this.classifyMedia(scored);

      // Step 7: Persist
      await this.mediaRepository.upsert(classified, upsertOptions);
      if (merged.alignment) await this.episodeMerge.saveAlignment(tmdbId, merged.alignment);

      // Fetch the persisted media item once — shared across steps 8–11 to avoid redundant DB calls
      const mediaItem = await this.mediaRepository.findByTmdbId(tmdbId, type);

      // Step 8: Record sync completion timestamp (before best-effort steps so partial failures
      // don't block the user-visible cooldown from reflecting actual sync work done)
      if (mediaItem) {
        await this.mediaRepository.updateLastSyncedAt(mediaItem.id, this.clock.now());
      } else {
        this.logger.warn(
          `${logPrefix} lastSyncedAt not recorded — findByTmdbId returned null after persist`,
        );
      }

      await this.saveStills(classified, mediaItem, logPrefix);

      // Step 9: Normalize watch providers
      await this.normalizeWatchProviders(classified, mediaItem, logPrefix);

      // Step 10: Evaluate catalog eligibility (both catalog and trending contexts if applicable)
      const isTrending = trending !== undefined && trending.score > 0;
      const isUpcoming = isAwaitingRelease(classified, type, this.clock.now());
      await this.evaluateCatalog(mediaItem, logPrefix, { isTrending, isUpcoming });

      // Step 11: Emit domain event for cross-module consumers (e.g. link pending import items)
      this.emitMediaSynced(tmdbId, type, mediaItem, logPrefix);

      this.logger.log(
        `${logPrefix} Synced: ${classified.title} (Ratingo: ${((classified.ratingoScore ?? 0) * SCORE_PERCENT_MULTIPLIER).toFixed(1)})`,
      );
      return TitleRefreshOutcome.UPDATED;
    } catch (error) {
      const err = toError(error);
      this.logger.error(`${logPrefix} Failed: ${err.message}`, err.stack);
      await this.markAsFailed(tmdbId, type, logPrefix, err.message);
      throw error;
    }
  }

  // ============================================================
  // PIPELINE STEPS
  // ============================================================

  /** Fetches base metadata from TMDB. Returns null if not found. */
  private async fetchBaseMedia(
    tmdbId: number,
    type: MediaType,
    logPrefix: string,
  ): Promise<NormalizedMedia | null> {
    const media =
      type === MediaType.MOVIE
        ? await this.tmdbAdapter.getMovie(tmdbId)
        : await this.tmdbAdapter.getShow(tmdbId);

    if (!media) {
      this.logger.warn(`${logPrefix} Not found in TMDB`);
      await this.mediaRepository.updateIngestionStatus(tmdbId, type, IngestionStatus.FAILED, {
        preserveReady: true,
      });
      return null;
    }

    return this.englishTitles.attach(media);
  }

  /** Enriches show with TVMaze episode data. No-op for movies. */
  private async enrichWithTvMaze(
    media: NormalizedMedia,
    type: MediaType,
  ): Promise<NormalizedMedia> {
    return type === MediaType.SHOW ? this.tvMazeSchedule.enrich(media) : media;
  }

  /** Fetches episodes from TMDB for seasons left empty after TVMaze enrichment. */
  private async enrichWithTmdbEpisodes(
    media: NormalizedMedia,
    type: MediaType,
    logPrefix: string,
  ): Promise<NormalizedMedia> {
    if (type !== MediaType.SHOW) return media;

    const seasons = media.details?.seasons;
    if (!seasons?.length) return media;

    const emptySeasons = seasons.filter((s) => s.episodes.length === 0 && s.number > 0);
    if (emptySeasons.length === 0) return media;

    const { tmdbId } = media.externalIds;

    try {
      const updatedSeasons = await Promise.all(
        seasons.map(async (season) => {
          if (season.episodes.length > 0 || season.number === 0) return season;

          const episodes = await this.tmdbAdapter.getSeasonEpisodes(tmdbId, season.number);
          if (episodes.length === 0) return season;

          return { ...season, episodes, episodeCount: episodes.length };
        }),
      );

      const allEpisodes = updatedSeasons.flatMap((s) => s.episodes);
      const now = new Date();
      const aired = allEpisodes.filter((e) => e.airDate && e.airDate <= now);
      const future = allEpisodes.filter((e) => e.airDate && e.airDate > now);

      const lastAirDate = aired.length
        ? aired.reduce((latest, e) =>
            e.airDate!.getTime() > latest.airDate!.getTime() ? e : latest,
          ).airDate!
        : null;
      const nextAirDate = future.length
        ? future.reduce((earliest, e) =>
            e.airDate!.getTime() < earliest.airDate!.getTime() ? e : earliest,
          ).airDate!
        : null;

      this.logger.debug(
        `${logPrefix} TMDB episode fallback: filled ${emptySeasons.length} season(s)`,
      );

      const totalEpisodesFromSeasons = updatedSeasons
        .filter((s) => s.number > 0)
        .reduce((sum, s) => sum + (s.episodeCount ?? 0), 0);

      return {
        ...media,
        details: {
          ...media.details,
          seasons: updatedSeasons,
          totalEpisodes:
            totalEpisodesFromSeasons > 0 ? totalEpisodesFromSeasons : media.details?.totalEpisodes,
          // TMDB is lower priority than TVMaze for air dates.
          // Existing value (set by TVMaze) takes precedence — only use TMDB if nothing else available.
          lastAirDate: media.details?.lastAirDate ?? lastAirDate,
          nextAirDate: media.details?.nextAirDate ?? nextAirDate,
        },
      };
    } catch (err) {
      this.logger.warn(`${logPrefix} TMDB episode fallback failed: ${(err as Error).message}`);
      return media;
    }
  }

  /** Fetches and attaches Trakt + OMDb ratings in parallel. */
  private async attachExternalRatings(
    media: NormalizedMedia,
    tmdbId: number,
    type: MediaType,
  ): Promise<NormalizedMedia> {
    if (type === MediaType.SHOW && isShowAwaitingPremiere(media, this.clock.now())) return media;

    const { imdbId } = media.externalIds;

    const [traktRating, omdbRatings] = await Promise.all([
      this.fetchTraktRatings(media, tmdbId, type),
      imdbId ? this.aggregatedRatings.getAggregatedRatings(imdbId, type) : Promise.resolve(null),
    ]);

    // NOTE: per-field null-guard is critical. OMDb often returns `null` for RT/Metacritic
    // even on successful calls. Spreading those nulls would clobber values filled by
    // other sources (e.g. MDBList backfill) on subsequent re-syncs.
    return {
      ...media,
      ...(traktRating && {
        ratingTrakt: traktRating.rating,
        voteCountTrakt: traktRating.votes,
        watchersCount: traktRating.watchers,
        totalWatchers: traktRating.totalWatchers,
      }),
      ...(omdbRatings?.imdbRating != null && { ratingImdb: omdbRatings.imdbRating }),
      ...(omdbRatings?.imdbVotes != null && { voteCountImdb: omdbRatings.imdbVotes }),
      ...(omdbRatings?.metacritic != null && { ratingMetacritic: omdbRatings.metacritic }),
      ...(omdbRatings?.rottenTomatoes != null && {
        ratingRottenTomatoes: omdbRatings.rottenTomatoes,
      }),
    };
  }

  private fetchTraktRatings(media: NormalizedMedia, tmdbId: number, type: MediaType) {
    if (type === MediaType.SHOW) return this.traktRatingsAdapter.getShowRatingsByTmdbId(tmdbId);
    if (isUnreleasedMovie(media, this.clock.now())) return Promise.resolve(null);
    return this.traktRatingsAdapter.getMovieRatingsByTmdbId(tmdbId);
  }

  /**
   * Fills score inputs that external sources failed to provide with currently stored values.
   *
   * Trakt/OMDb adapters are best-effort and return null/empty on transient failures
   * (indistinguishable from "not found"). Without this, calculateScores would run with
   * watchers=0 / missing ratings and upsertMediaStats would overwrite the stored
   * ratingoScore/qualityScore/popularityScore with degraded values. Only gaps are filled
   * (fresh values always win), so "not found" sources simply keep the last known value.
   * Best-effort: any lookup error leaves the media unchanged.
   */
  private async fillMissingScoreInputsFromStored(
    media: NormalizedMedia,
    tmdbId: number,
    type: MediaType,
    logPrefix: string,
  ): Promise<NormalizedMedia> {
    const hasGap =
      media.ratingTrakt == null ||
      media.voteCountTrakt == null ||
      media.totalWatchers == null ||
      media.ratingImdb == null ||
      media.voteCountImdb == null ||
      media.ratingMetacritic == null ||
      media.ratingRottenTomatoes == null ||
      this.lacksLastAirDate(media, type);
    if (!hasGap) return media;

    try {
      const existing = await this.mediaRepository.findByTmdbId(tmdbId, type);
      if (!existing) return media;

      const stored = await this.mediaRepository.findByIdForScoring(existing.id);
      if (!stored) return media;

      // Only set a field when a value exists, so no new nulls reach the persistence mapper
      const fill = <K extends keyof NormalizedMedia>(key: K, storedValue: number | null) =>
        media[key] == null && storedValue != null ? { [key]: storedValue } : {};

      return {
        ...media,
        ...fill('ratingTrakt', stored.ratingTrakt),
        ...fill('voteCountTrakt', stored.voteCountTrakt),
        ...fill('ratingImdb', stored.ratingImdb),
        ...fill('voteCountImdb', stored.voteCountImdb),
        ...fill('ratingMetacritic', stored.ratingMetacritic),
        ...fill('ratingRottenTomatoes', stored.ratingRottenTomatoes),
        ...fill('watchersCount', stored.watchersCount),
        ...fill('totalWatchers', stored.totalWatchers),
        ...this.withStoredLastAirDate(media, type, stored.lastAirDate),
      };
    } catch (error) {
      this.logger.warn(
        `${logPrefix} Could not load stored score inputs, scoring with fetched data only: ${(error as Error).message}`,
      );
      return media;
    }
  }

  private lacksLastAirDate(media: NormalizedMedia, type: MediaType): boolean {
    return type === MediaType.SHOW && !!media.details && media.details.lastAirDate === undefined;
  }

  private withStoredLastAirDate(
    media: NormalizedMedia,
    type: MediaType,
    storedLastAirDate: Date | null,
  ): Partial<NormalizedMedia> {
    if (!this.lacksLastAirDate(media, type) || !storedLastAirDate) return {};
    return { details: { ...media.details, lastAirDate: storedLastAirDate } };
  }

  /** Applies trending score and rank if provided. */
  private applyTrending(
    media: NormalizedMedia,
    trending?: { score: number; rank: number },
  ): NormalizedMedia {
    if (!trending) return media;

    return {
      ...media,
      trendingScore: trending.score,
      trendingRank: trending.rank,
      trendingUpdatedAt: new Date(),
    };
  }

  /** Calculates Ratingo composite scores. */
  private calculateScores(media: NormalizedMedia): NormalizedMedia {
    const scores = this.scoreCalculator.calculate({
      tmdbPopularity: media.popularity,
      traktTotalWatchers: media.totalWatchers ?? 0, // From Trakt /stats endpoint
      traktLiveWatchers: media.watchersCount, // From Trakt /watching endpoint (optional bonus)
      imdbRating: media.ratingImdb,
      traktRating: media.ratingTrakt,
      metacriticRating: media.ratingMetacritic,
      rottenTomatoesRating: media.ratingRottenTomatoes,
      imdbVotes: media.voteCountImdb,
      traktVotes: media.voteCountTrakt,
      tmdbRating: media.rating,
      tmdbVotes: media.voteCount,
      releaseDate: media.releaseDate,
      lastAirDate: media.details?.lastAirDate, // For shows: use last episode date for freshness
    });

    return {
      ...media,
      ratingoScore: scores.ratingoScore,
      qualityScore: scores.qualityScore,
      popularityScore: scores.popularityScore,
      freshnessScore: scores.freshnessScore,
      ingestionStatus: IngestionStatus.READY,
    };
  }

  /** Classifies content for catalog policy filtering. */
  private classifyMedia(media: NormalizedMedia): NormalizedMedia {
    const genreIds = media.genres.map((g) => g.tmdbId);

    return {
      ...media,
      contentClass: classifyContent({
        originCountries: media.originCountries ?? null,
        originalLanguage: media.originalLanguage ?? null,
        genreIds,
      }),
    };
  }

  private async saveStills(
    { stills, type, externalIds: { tmdbId } }: NormalizedMedia,
    mediaItem: { id: string } | null,
    logPrefix: string,
  ): Promise<void> {
    if (stills === undefined || mediaItem === null) return;
    try {
      const title = { mediaItemId: mediaItem.id, tmdbId, type };
      await this.titleStills.save(title, stills, this.clock.now());
    } catch (error) {
      this.logger.warn(`${logPrefix} Stills were not saved: ${errorMessage(error)}`);
    }
  }

  /** Normalizes watch providers and stores in media_watch_offers table. */
  private async normalizeWatchProviders(
    media: NormalizedMedia,
    mediaItem: { id: string } | null,
    logPrefix: string,
  ): Promise<void> {
    // undefined = providers were not part of this sync payload → leave existing offers alone.
    // null / {} = TMDB responded but has no UA/US providers → normalize with an empty map so
    // stale offers for managed regions get removed.
    if (media.watchProvidersRaw === undefined) {
      return;
    }

    if (!mediaItem) {
      this.logger.warn(`${logPrefix} Cannot normalize providers: media item not found`);
      return;
    }

    try {
      const result = await this.normalizationService.normalizeWatchProviders(
        mediaItem.id,
        media.watchProvidersRaw ?? {},
      );

      if (result.unmappedCount > 0) {
        this.logger.debug(
          `${logPrefix} Normalized providers: ${result.offersCreated} offers, ${result.unmappedCount} unmapped`,
        );
      }
    } catch (error) {
      // Best-effort: log warning but don't fail the sync
      this.logger.warn(`${logPrefix} Provider normalization failed: ${(error as Error).message}`);
    }
  }

  /** Triggers catalog eligibility evaluation if service available. */
  private async evaluateCatalog(
    mediaItem: { id: string } | null,
    logPrefix: string,
    surfaces: { isTrending: boolean; isUpcoming: boolean },
  ): Promise<void> {
    if (!this.catalogEvaluator) return;
    if (!mediaItem) return;

    try {
      // Always evaluate for catalog context
      await this.catalogEvaluator.evaluateOne({
        mediaItemId: mediaItem.id,
        context: EvaluationContext.CATALOG,
      });

      // Additionally evaluate for trending context if item came from trending pipeline
      // This allows relaxed requirements for trending display surface
      if (surfaces.isTrending) {
        await this.catalogEvaluator.evaluateOne({
          mediaItemId: mediaItem.id,
          context: EvaluationContext.TRENDING,
        });
      }

      if (surfaces.isUpcoming) {
        await this.catalogEvaluator.evaluateOne({
          mediaItemId: mediaItem.id,
          context: EvaluationContext.UPCOMING,
        });
      }

      this.logger.debug(
        `${logPrefix} Evaluated catalog eligibility (trending=${surfaces.isTrending}, upcoming=${surfaces.isUpcoming})`,
      );
    } catch (evalError) {
      this.logger.warn(`${logPrefix} Catalog evaluation failed: ${errorMessage(evalError)}`);
    }
  }

  /**
   * Marks media as failed in database.
   * A READY item is never downgraded: it keeps serving the last good data and the
   * failure is only logged (with reason) so the next sync can retry.
   */
  private async markAsFailed(
    tmdbId: number,
    type: MediaType,
    logPrefix: string,
    reason: string,
  ): Promise<void> {
    try {
      await this.mediaRepository.updateIngestionStatus(tmdbId, type, IngestionStatus.FAILED, {
        preserveReady: true,
      });
      this.logger.warn(
        `${logPrefix} Sync failed (reason: ${reason}); item marked FAILED unless it was already READY`,
      );
    } catch (statusError) {
      this.logger.warn(`${logPrefix} Failed to mark as failed: ${(statusError as Error).message}`);
    }
  }

  /**
   * Emits 'media.synced' event for cross-module consumers.
   *
   * Uses the pre-fetched mediaItem from processMedia to avoid a redundant DB query.
   * Best-effort: logs warning on failure, does not rethrow.
   */
  private emitMediaSynced(
    tmdbId: number,
    type: MediaType,
    mediaItem: { id: string } | null,
    logPrefix: string,
  ): void {
    if (!mediaItem) {
      this.logger.warn(`${logPrefix} Cannot emit media.synced: media item not found`);
      return;
    }

    try {
      const eventType = type === MediaType.MOVIE ? 'movie' : 'show';
      this.eventEmitter.emit(
        MediaSyncedEvent.eventName,
        new MediaSyncedEvent(tmdbId, eventType, mediaItem.id),
      );

      this.logger.debug(
        `${logPrefix} Emitted ${MediaSyncedEvent.eventName} mediaItemId=${mediaItem.id}`,
      );
    } catch (error) {
      // Best-effort: log warning but don't fail the sync
      this.logger.warn(`${logPrefix} Failed to emit media.synced: ${(error as Error).message}`);
    }
  }

  // ============================================================
  // PUBLIC QUERY METHODS (for controller)
  // ============================================================

  /**
   * Checks if media already exists in database.
   *
   * @param {number} tmdbId - TMDB ID
   * @param {MediaType} type - Media type (TMDB movie/TV id spaces overlap; pass whenever known)
   * @returns {Promise<ExistingMediaResult | null>} Existing media info or null
   */
  public async findExistingMedia(
    tmdbId: number,
    type?: MediaType,
  ): Promise<ExistingMediaResult | null> {
    return this.mediaRepository.findByTmdbId(tmdbId, type);
  }

  /**
   * Gets media slug by TMDB ID.
   *
   * @param {number} tmdbId - TMDB ID
   * @param {MediaType} type - Media type (TMDB movie/TV id spaces overlap; pass whenever known)
   * @returns {Promise<string | null>} Slug or null if not found
   */
  public async getSlugByTmdbId(tmdbId: number, type?: MediaType): Promise<string | null> {
    const media = await this.mediaRepository.findByTmdbId(tmdbId, type);
    return media?.slug ?? null;
  }

  /**
   * Creates a stub media item and returns info for queueing.
   * Fetches title from TMDB and generates slug.
   *
   * @param {number} tmdbId - TMDB ID
   * @param {MediaType} type - Media type
   * @returns {Promise<MediaStubResult>} Stub info with id, slug, title
   */
  public async createStubForIngestion(tmdbId: number, type: MediaType): Promise<MediaStubResult> {
    // Fetch title from TMDB
    const media =
      type === MediaType.MOVIE
        ? await this.tmdbAdapter.getMovie(tmdbId)
        : await this.tmdbAdapter.getShow(tmdbId);

    const title = media?.title || `TMDB #${tmdbId}`;
    const slug = generateSlug(title, tmdbId);

    const stub = await this.mediaRepository.upsertStub({
      tmdbId,
      type,
      title: media?.title || null,
      slug,
      ingestionStatus: IngestionStatus.IMPORTING,
    });

    return {
      id: stub.id,
      slug: stub.slug,
      title,
    };
  }
}
