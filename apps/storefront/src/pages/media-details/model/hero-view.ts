import type { MediaDetailsView, MovieDetailsView, ShowDetailsView } from './details-view';

type SharedField =
  | 'mediaItemId'
  | 'slug'
  | 'title'
  | 'originalTitle'
  | 'originalLanguage'
  | 'englishTitle'
  | 'posterUrl'
  | 'posterPlaceholderUrl'
  | 'year'
  | 'ageRating'
  | 'genres'
  | 'watchingNow'
  | 'totalWatchers'
  | 'verdict'
  | 'externalRatings'
  | 'upcoming';

export type HeroView =
  | Pick<MovieDetailsView, SharedField | 'type' | 'runtimeMinutes' | 'upcomingRelease'>
  | Pick<ShowDetailsView, SharedField | 'type' | 'seasonCount' | 'status' | 'premiereDate'>;

export function toHeroView(view: MediaDetailsView): HeroView {
  const shared = {
    mediaItemId: view.mediaItemId,
    slug: view.slug,
    title: view.title,
    originalTitle: view.originalTitle,
    originalLanguage: view.originalLanguage,
    englishTitle: view.englishTitle,
    posterUrl: view.posterUrl,
    posterPlaceholderUrl: view.posterPlaceholderUrl,
    year: view.year,
    ageRating: view.ageRating,
    genres: view.genres,
    watchingNow: view.watchingNow,
    totalWatchers: view.totalWatchers,
    verdict: view.verdict,
    externalRatings: view.externalRatings,
    upcoming: view.upcoming,
  };
  if (view.type === 'movie') {
    const { type, runtimeMinutes, upcomingRelease } = view;
    return { ...shared, type, runtimeMinutes, upcomingRelease };
  }
  const { type, seasonCount, status, premiereDate } = view;
  return { ...shared, type, seasonCount, status, premiereDate };
}
