import { hasAired, toSeasons, type Season } from '@/entities/episode';
import { ratingVerdict, type RatingSource, type RatingVerdict } from '@/entities/media';
import { toCommunity, type Community } from '@/features/community-rating';
import type { MediaType, MovieDetails, ReleaseKind, ShowDetails } from '@/shared/api';
import {
  percentFromScore,
  positiveNumber,
  scoreFromPercent,
  yearFromDate,
  type TitleNames,
} from '@/shared/lib';
import { toCredits, type Credits } from './credits';
import { toStills, type TitleStills } from './stills/stills';
import { toTrailers, type Trailer } from './trailers';
import type { UpcomingKind } from './action-media';

type MovieStatus = NonNullable<MovieDetails['status']>;
export type ShowStatus = NonNullable<ShowDetails['status']>;

export interface ExternalRating {
  source: RatingSource;
  value: number;
}

interface DetailsBase extends TitleNames {
  mediaItemId: string;
  slug: string;
  overview?: string;
  tagline?: string;
  ageRating?: string;
  posterUrl?: string;
  posterPlaceholderUrl?: string;
  backdropUrl?: string;
  mobileBackdropUrl?: string;
  year?: number;
  releaseDate?: string;
  isReleaseYearOnly: boolean;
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
  stills: TitleStills;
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
  theatricalReleaseDate?: string;
  digitalReleaseDate?: string;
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

function toBase(media: MovieDetails | ShowDetails): DetailsBase {
  const score = scoreFromPercent(media.stats?.qualityScore);
  return {
    mediaItemId: media.id,
    slug: media.slug,
    title: media.title,
    originalTitle: media.originalTitle,
    originalLanguage: media.originalLanguage,
    englishTitle: media.englishTitle,
    overview: media.overview?.trim() || undefined,
    tagline: media.tagline?.trim() || undefined,
    ageRating: media.ageRating ?? undefined,
    posterUrl: media.poster?.medium,
    posterPlaceholderUrl: media.poster?.small,
    backdropUrl: media.backdrop?.large,
    mobileBackdropUrl: media.mobileBackdrop?.large,
    year: yearFromDate(media.releaseDate),
    releaseDate: media.releaseDate ?? undefined,
    isReleaseYearOnly: media.releaseDateYearOnly ?? false,
    genres: (media.genres ?? []).map((genre) => genre.name),
    score,
    verdict: score === undefined ? undefined : ratingVerdict(score),
    verdictMessageKey: media.verdict?.messageKey ?? undefined,
    externalRatings: toExternalRatings(media.externalRatings),
    watchingNow: positiveNumber(media.stats?.liveWatchers),
    totalWatchers: positiveNumber(media.stats?.totalWatchers),
    community: toCommunity(media.stats),
    credits: toCredits(media.credits),
    castCount: media.castCount,
    trailers: toTrailers(media.videos ?? [], media.primaryTrailer),
    stills: toStills(media.stills),
  };
}

const UNRELEASED_STATUSES: ReadonlySet<MovieStatus> = new Set([
  'Rumored',
  'Planned',
  'In Production',
  'Post Production',
]);

function isReleaseDateUnknown(movie: MovieDetails): boolean {
  const hasDate = Boolean(
    movie.releaseDate || movie.theatricalReleaseDate || movie.digitalReleaseDate,
  );
  return !hasDate && movie.status != null && UNRELEASED_STATUSES.has(movie.status);
}

function upcomingKind(isDated: boolean, isUndated: boolean): UpcomingKind | undefined {
  if (isDated) return 'dated';
  return isUndated ? 'undated' : undefined;
}

function upcomingReleaseOf(movie: MovieDetails): UpcomingReleaseDate | undefined {
  if (movie.releaseStatus !== 'upcoming') return undefined;
  if (movie.theatricalReleaseDate) return { date: movie.theatricalReleaseDate, kind: 'theatrical' };
  if (movie.digitalReleaseDate) return { date: movie.digitalReleaseDate, kind: 'digital' };
  return movie.releaseDate ? { date: movie.releaseDate, kind: 'theatrical' } : undefined;
}

export function fromMovieDetails(movie: MovieDetails): MovieDetailsView {
  const upcomingRelease = upcomingReleaseOf(movie);
  return {
    ...toBase(movie),
    type: 'movie',
    runtimeMinutes: positiveNumber(movie.runtime),
    status: movie.status ?? undefined,
    upcomingRelease,
    theatricalReleaseDate: movie.theatricalReleaseDate ?? undefined,
    digitalReleaseDate: movie.digitalReleaseDate ?? undefined,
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

export function fromShowDetails(show: ShowDetails, now: Date): ShowDetailsView {
  const seasons = toSeasons(show.seasons);
  const isAwaitingPremiere = !hasAiredEpisode(seasons, now);
  const premiereDate = isAwaitingPremiere ? premiereDateOf(show, now) : undefined;
  return {
    ...toBase(show),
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
