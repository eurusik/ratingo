import { Inject, Injectable } from '@nestjs/common';

import { addUtcDays, startOfUtcDay } from '@/common/utils/date.util';
import {
  SITEMAP_MIN_VOTE_COUNT,
  SITEMAP_RECENT_RELEASE_DAYS,
} from '@/modules/catalog/domain/constants/sitemap.constants';
import {
  type ISitemapRepository,
  SITEMAP_REPOSITORY,
  type SitemapCriteria,
  type SitemapItem,
} from '@/modules/catalog/domain/repositories/sitemap.repository.interface';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

/**
 * Provides lightweight slug + updatedAt lists for sitemap generation.
 * Returns non-deleted, fully-ingested shows and released movies that have something to read,
 * a Cyrillic title, enough votes or a recent release date.
 */
@Injectable()
export class CatalogSitemapService {
  constructor(
    @Inject(SITEMAP_REPOSITORY)
    private readonly sitemapRepository: ISitemapRepository,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  getMovieSitemapItems(): Promise<SitemapItem[]> {
    const now = this.clock.now();
    return this.sitemapRepository.findReleasedMovies(now, this.criteriaAt(now));
  }

  getShowSitemapItems(): Promise<SitemapItem[]> {
    return this.sitemapRepository.findReadyShows(this.criteriaAt(this.clock.now()));
  }

  private criteriaAt(now: Date): SitemapCriteria {
    return {
      minVoteCount: SITEMAP_MIN_VOTE_COUNT,
      recentSince: addUtcDays(startOfUtcDay(now), -SITEMAP_RECENT_RELEASE_DAYS),
    };
  }
}
