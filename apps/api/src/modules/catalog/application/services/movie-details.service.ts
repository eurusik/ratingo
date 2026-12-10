import { Inject, Injectable } from '@nestjs/common';

import { getBestRating, isNewRelease } from '@/common/utils/media.utils';
import { MovieNotFoundError } from '@/modules/catalog/domain/errors';
import {
  type IMovieRepository,
  MOVIE_REPOSITORY,
} from '@/modules/catalog/domain/repositories/movie.repository.interface';
import type { EnrichedMovieDetails, MovieDetailsView } from '@/modules/catalog/domain/types';
import { computeReleaseStatus } from '@/modules/catalog/domain/utils/release-status.utils';
import { CARD_LIST_CONTEXT } from '@/modules/shared/cards';
import { isHitQuality } from '@/modules/shared/cards';
import { buildCardMeta, extractContinuePoint } from '@/modules/shared/cards';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import { MovieVerdictService } from '@/modules/shared/verdict';
import { mapBadgeToPopularitySignal } from '@/modules/shared/verdict';

import { CatalogUserStateEnricher } from './catalog-userstate-enricher.service';
import { TitleCreditsRefreshRequester } from './title-credits-refresh-requester.service';

/**
 * Application service for movie details operations.
 * Orchestrates fetching, enrichment, and business logic computation.
 */
@Injectable()
export class MovieDetailsService {
  constructor(
    @Inject(MOVIE_REPOSITORY)
    private readonly movieRepository: IMovieRepository,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
    private readonly userStateEnricher: CatalogUserStateEnricher,
    private readonly creditsRefresh: TitleCreditsRefreshRequester,
    private readonly verdictService: MovieVerdictService,
  ) {}

  /**
   * Fetches movie details by slug and enriches with user state, card, and verdict.
   *
   * @throws MovieNotFoundError if movie not found
   */
  async getBySlug(slug: string, userId?: string | null): Promise<EnrichedMovieDetails> {
    const found = await this.movieRepository.findBySlug(slug);

    if (!found) {
      throw new MovieNotFoundError(slug);
    }

    const { fullCreditsStored, ...movie } = found;
    void this.creditsRefresh.requestWhenMissing({ mediaItemId: movie.id, fullCreditsStored });

    const enriched = await this.userStateEnricher.enrichOne(userId, {
      ...movie,
      userState: null,
    });

    const card = this.buildCard(movie, enriched.userState);
    const now = this.clock.now();

    const releaseStatus = computeReleaseStatus(movie, now);

    const verdict = this.computeVerdict(movie, releaseStatus, card);

    return {
      ...enriched,
      card,
      releaseStatus,
      verdict,
    };
  }

  private buildCard(
    movie: MovieDetailsView,
    userState: EnrichedMovieDetails['userState'],
  ): EnrichedMovieDetails['card'] {
    return buildCardMeta(
      {
        hasUserEntry: Boolean(userState),
        userState: userState?.state ?? null,
        continuePoint: extractContinuePoint(userState?.progress ?? null),
        hasNewEpisode: false,
        isNewRelease: isNewRelease(movie.releaseDate),
        isHit: isHitQuality(movie.externalRatings),
        trendDelta: null,
        isTrending: false,
      },
      CARD_LIST_CONTEXT.DEFAULT,
    );
  }

  private computeVerdict(
    movie: MovieDetailsView,
    releaseStatus: EnrichedMovieDetails['releaseStatus'],
    card: EnrichedMovieDetails['card'],
  ): EnrichedMovieDetails['verdict'] {
    const { rating: bestRating, source: bestRatingSource } = getBestRating(movie.externalRatings);

    return this.verdictService.compute({
      releaseStatus,
      ratingoScore: movie.stats.ratingoScore ?? null,
      avgRating: bestRating?.rating ?? null,
      voteCount: bestRating?.voteCount ?? null,
      ratingSource: bestRatingSource,
      popularitySignal: mapBadgeToPopularitySignal(card?.badgeKey),
      popularity: movie.stats.popularityScore ?? null,
      releaseDate: movie.releaseDate ?? null,
    });
  }
}
