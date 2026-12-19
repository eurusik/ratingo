import { hasAired, toSeasons, type Season } from '@/entities/episode';
import { ratingVerdict, type RatingSource, type RatingVerdict } from '@/entities/media';
import type { MediaType, MovieDetails, ReleaseKind, ShowDetails } from '@/shared/api';
import type { Locale } from '@/shared/i18n';
import {
  percentFromScore,
  positiveNumber,
  scoreFromPercent,
  shownOriginalTitle,
  yearFromDate,
} from '@/shared/lib';
import { toCredits, type Credits } from './credits';
import { toTrailers, type Trailer } from './trailers';
import type { UpcomingKind } from './action-media';

type MovieStatus = NonNullable<MovieDetails['status']>;
export type ShowStatus = NonNullable<ShowDetails['status']>;
type RecentRater = NonNullable<NonNullable<MovieDetails['stats']>['recentRaters']>[number];

export interface ExternalRating {
  source: RatingSource;
  value: number;
}

export interface Community {
  raters: RecentRater[];
  ratingCount: number;
  averageScore?: number;
}

interface DetailsBase {
  mediaItemId: string;
  slug: string;
  title: string;
  originalTitle?: string;
  originalLanguage?: string;
  overview?: string;
  posterUrl?: string;
  posterPlaceholderUrl?: string;
  backdropUrl?: string;
  backdropLargeUrl?: string;
  year?: number;
  releaseDate?: string;
  genres: string[];
  score?: number;
  verdict?: RatingVerdict;
  verdictMessageKey?: string;
  externalRatings: ExternalRating[];
  watchingNow?: number;
  totalWatchers?: number;
  community: Community;
  credits: Credits;
  castCount: number;
  trailers: Trailer[];
  upcoming?: UpcomingKind;
}

interface UpcomingReleaseDate {
  date: string;
  kind: ReleaseKind;
}

export interface MovieDetailsView extends DetailsBase {
  type: Extract<MediaType, 'movie'>;
  runtimeMinutes?: number;
  status?: MovieStatus;
  upcomingRelease?: UpcomingReleaseDate;
  budget?: number;
  revenue?: number;
}

export interface ShowDetailsView extends DetailsBase {
  type: Extract<MediaType, 'show'>;
  showId: string;
  seasons: Season[];
  seasonCount?: number;
  episodeCount?: number;
  status?: ShowStatus;
  lastAirDate?: string;
  premiereDate?: string;
}

export type MediaDetailsView = MovieDetailsView | ShowDetailsView;

const SHOWN_RATERS = 3;

function toExternalRatings(ratings: MovieDetails['externalRatings']): ExternalRating[] {
  const traktScore = positiveNumber(ratings?.trakt?.rating);
  const candidates: Array<[RatingSource, number | undefined]> = [
    ['imdb', positiveNumber(ratings?.imdb?.rating)],
    ['rtCritics', positiveNumber(ratings?.rottenTomatoes?.rating)],
    ['rtAudience', positiveNumber(ratings?.rottenTomatoesAudience?.rating)],
    ['metacritic', positiveNumber(ratings?.metacritic?.rating)],
    ['trakt', traktScore === undefined ? undefined : percentFromScore(traktScore)],
  ];
  return candidates.flatMap(([source, value]) => (value === undefined ? [] : [{ source, value }]));
}

function toBase(media: MovieDetails | ShowDetails, locale: Locale): DetailsBase {
  const score = scoreFromPercent(media.stats?.qualityScore);
  const raters = media.stats?.recentRaters ?? [];
  return {
    mediaItemId: media.id,
    slug: media.slug,
    title: media.title,
    originalTitle: shownOriginalTitle(media.title, media.originalTitle, locale),
    originalLanguage: media.originalLanguage ?? undefined,
    overview: media.overview?.trim() || undefined,
    posterUrl: media.poster?.medium,
    posterPlaceholderUrl: media.poster?.small,
    backdropUrl: media.backdrop?.medium,
    backdropLargeUrl: media.backdrop?.large,
    year: yearFromDate(media.releaseDate),
    releaseDate: media.releaseDate ?? undefined,
    genres: (media.genres ?? []).map((genre) => genre.name),
    score,
    verdict: score === undefined ? undefined : ratingVerdict(score),
    verdictMessageKey: media.verdict?.messageKey ?? undefined,
    externalRatings: toExternalRatings(media.externalRatings),
    watchingNow: positiveNumber(media.stats?.liveWatchers),
    totalWatchers: positiveNumber(media.stats?.totalWatchers),
    community: {
      raters: raters.slice(0, SHOWN_RATERS),
      ratingCount: Math.max(media.stats?.communityRatingCount ?? 0, raters.length),
      averageScore: scoreFromPercent(media.stats?.communityAverageRating),
    },
    credits: toCredits(media.credits),
    castCount: media.castCount,
    trailers: toTrailers(media.videos ?? [], media.primaryTrailer),
  };
}

type MovieReleaseDates = Partial<
  Record<'theatricalReleaseDate' | 'digitalReleaseDate', string | null>
>;

const UNRELEASED_STATUSES: ReadonlySet<MovieStatus> = new Set([
  'Rumored',
  'Planned',
  'In Production',
  'Post Production',
]);

function isReleaseDateUnknown(movie: MovieDetails & MovieReleaseDates): boolean {
  const hasDate = Boolean(
    movie.releaseDate || movie.theatricalReleaseDate || movie.digitalReleaseDate,
  );
  return !hasDate && movie.status != null && UNRELEASED_STATUSES.has(movie.status);
}

function upcomingKind(isDated: boolean, isUndated: boolean): UpcomingKind | undefined {
  if (isDated) return 'dated';
  return isUndated ? 'undated' : undefined;
}

function upcomingReleaseOf(
  movie: MovieDetails & MovieReleaseDates,
): UpcomingReleaseDate | undefined {
  if (movie.releaseStatus !== 'upcoming') return undefined;
  if (movie.theatricalReleaseDate) return { date: movie.theatricalReleaseDate, kind: 'theatrical' };
  if (movie.digitalReleaseDate) return { date: movie.digitalReleaseDate, kind: 'digital' };
  return movie.releaseDate ? { date: movie.releaseDate, kind: 'theatrical' } : undefined;
}

export function fromMovieDetails(movie: MovieDetails, locale: Locale): MovieDetailsView {
  const upcomingRelease = upcomingReleaseOf(movie);
  return {
    ...toBase(movie, locale),
    type: 'movie',
    runtimeMinutes: positiveNumber(movie.runtime),
    status: movie.status ?? undefined,
    upcomingRelease,
    upcoming: upcomingKind(Boolean(upcomingRelease), isReleaseDateUnknown(movie)),
    budget: positiveNumber(movie.budget),
    revenue: positiveNumber(movie.revenue),
  };
}

const UNRELEASED_SHOW_STATUSES: ReadonlySet<ShowStatus> = new Set([
  'Planned',
  'In Production',
  'Pilot',
]);

function premiereDateOf(show: ShowDetails, now: Date): string | undefined {
  if (!show.releaseDate) return undefined;
  return Date.parse(show.releaseDate) > now.getTime() ? show.releaseDate : undefined;
}

function isPremiereDateUnknown(show: ShowDetails): boolean {
  return !show.releaseDate && show.status != null && UNRELEASED_SHOW_STATUSES.has(show.status);
}

function hasAiredEpisode(seasons: readonly Season[], now: Date): boolean {
  return seasons.some((season) =>
    season.episodes.some((episode) => hasAired(episode, now.getTime())),
  );
}

export function fromShowDetails(show: ShowDetails, now: Date, locale: Locale): ShowDetailsView {
  const seasons = toSeasons(show.seasons);
  const isAwaitingPremiere = !hasAiredEpisode(seasons, now);
  const premiereDate = isAwaitingPremiere ? premiereDateOf(show, now) : undefined;
  return {
    ...toBase(show, locale),
    type: 'show',
    showId: show.showId,
    seasons,
    seasonCount: positiveNumber(show.totalSeasons),
    episodeCount: positiveNumber(show.totalEpisodes),
    status: show.status ?? undefined,
    lastAirDate: show.lastAirDate ?? undefined,
    premiereDate,
    upcoming: upcomingKind(
      Boolean(premiereDate),
      isAwaitingPremiere && isPremiereDateUnknown(show),
    ),
  };
}
