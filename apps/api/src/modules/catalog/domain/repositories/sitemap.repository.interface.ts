export interface SitemapItem {
  slug: string;
  updatedAt: Date;
}

export interface SitemapCriteria {
  minVoteCount: number;
  recentSince: Date;
}

export interface ISitemapRepository {
  findReleasedMovies(releasedBy: Date, criteria: SitemapCriteria): Promise<SitemapItem[]>;
  findReadyShows(criteria: SitemapCriteria): Promise<SitemapItem[]>;
}

export const SITEMAP_REPOSITORY = Symbol('SITEMAP_REPOSITORY');
