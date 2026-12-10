import { Inject, Injectable } from '@nestjs/common';

import { hasRecentEpisode, isNewRelease } from '@/common/utils/media.utils';
import { ShowNotFoundError } from '@/modules/catalog/domain/errors';
import {
  type IShowRepository,
  SHOW_REPOSITORY,
} from '@/modules/catalog/domain/repositories/show.repository.interface';
import type {
  EnrichedShowDetails,
  ShowDetailsView,
  EpisodeOverviewText,
} from '@/modules/catalog/domain/types/show-details.types';
import { CARD_LIST_CONTEXT } from '@/modules/shared/cards';
import { isHitQuality } from '@/modules/shared/cards';
import { buildCardMeta, extractContinuePoint } from '@/modules/shared/cards';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import { pickUkrainianText } from '@/modules/shared/episode-text';
import { computeShowVerdict } from '@/modules/shared/verdict';
import { mapBadgeToPopularitySignal } from '@/modules/shared/verdict';

import { CatalogUserStateEnricher } from './catalog-userstate-enricher.service';
import { TitleCreditsRefreshRequester } from './title-credits-refresh-requester.service';

/**
 * Application service for show details operations.
 * Orchestrates fetching, enrichment, and business logic computation.
 */
@Injectable()
export class ShowDetailsService {
  constructor(
    @Inject(SHOW_REPOSITORY)
    private readonly showRepository: IShowRepository,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
    private readonly userStateEnricher: CatalogUserStateEnricher,
    private readonly creditsRefresh: TitleCreditsRefreshRequester,
  ) {}

  /**
   * Fetches show details by slug and enriches with user state, card, and verdict.
   *
   * @throws ShowNotFoundError if show not found
   */
  async getBySlug(slug: string, userId?: string | null): Promise<EnrichedShowDetails> {
    const found = await this.showRepository.findBySlug(slug);

    if (!found) {
      throw new ShowNotFoundError(slug);
    }

    const { fullCreditsStored, ...show } = found;
    void this.creditsRefresh.requestWhenMissing({ mediaItemId: show.id, fullCreditsStored });

    const enriched = await this.userStateEnricher.enrichOne(userId, {
      ...show,
      userState: null,
    });

    const card = this.buildCard(show, enriched.userState);
    const { verdict, statusHint } = this.computeVerdict(show, card);

    return {
      ...enriched,
      card,
      verdict,
      statusHint,
    };
  }

  async getSeasonOverviews(slug: string, seasonNumber: number): Promise<EpisodeOverviewText[]> {
    const episodes = await this.showRepository.findSeasonOverviews(slug, seasonNumber);
    return episodes.flatMap(({ number, overview }) => {
      const text = overview?.trim();
      if (!text) return [];
      return [{ number, overview: text, isUkrainian: pickUkrainianText(text) !== null }];
    });
  }

  private buildCard(
    show: ShowDetailsView,
    userState: EnrichedShowDetails['userState'],
  ): EnrichedShowDetails['card'] {
    return buildCardMeta(
      {
        hasUserEntry: Boolean(userState),
        userState: userState?.state ?? null,
        continuePoint: extractContinuePoint(userState?.progress ?? null),
        hasNewEpisode: hasRecentEpisode(show.lastAirDate),
        isNewRelease: isNewRelease(show.releaseDate),
        isHit: isHitQuality(show.externalRatings),
        trendDelta: null,
        isTrending: false,
      },
      CARD_LIST_CONTEXT.DEFAULT,
    );
  }

  private computeVerdict(
    show: ShowDetailsView,
    card: EnrichedShowDetails['card'],
  ): { verdict: EnrichedShowDetails['verdict']; statusHint: EnrichedShowDetails['statusHint'] } {
    return computeShowVerdict(
      {
        status: show.status,
        externalRatings: show.externalRatings,
        popularitySignal: mapBadgeToPopularitySignal(card?.badgeKey),
        popularity: show.stats.popularityScore ?? null,
        totalSeasons: show.totalSeasons,
        lastAirDate: show.lastAirDate,
        firstAirDate: show.releaseDate ?? null,
      },
      this.clock.now(),
    );
  }
}
