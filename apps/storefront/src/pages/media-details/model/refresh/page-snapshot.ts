import type { Episode, Season } from '@/entities/episode';
import type { ExternalRating, MediaDetailsView } from '../details-view';

const HASH_SEED = 5381;
const HASH_STEP = 33;

export interface PageSnapshot {
  episodeCount: number;
  trailerKeys: string[];
  ratings: string;
  dates: string;
  names: string;
  overview: string;
  pictures: string;
  people: string;
  episodes: string;
  rest: string;
}

function digestOf(...values: unknown[]): string {
  const text = JSON.stringify(values);
  let hash = HASH_SEED;
  for (let index = 0; index < text.length; index += 1) {
    hash = (Math.imul(hash, HASH_STEP) ^ text.charCodeAt(index)) >>> 0;
  }
  return hash.toString(36);
}

const inTenths = (value: number | undefined) => value?.toFixed(1);

function shownRating({ source, value }: ExternalRating) {
  return [source, source === 'imdb' ? inTenths(value) : Math.round(value)];
}

function episodeFacts(episode: Episode) {
  const { seasonNumber, number, title, originalTitle, airDate, stillPath, runtimeMinutes, rating } =
    episode;
  return [
    seasonNumber,
    number,
    title,
    originalTitle,
    airDate,
    stillPath,
    runtimeMinutes,
    inTenths(rating),
  ];
}

function episodesIn(seasons: readonly Season[]): Episode[] {
  return seasons.flatMap((season) => season.episodes);
}

export function toPageSnapshot(view: MediaDetailsView): PageSnapshot {
  const isShow = view.type === 'show';
  const episodes = isShow ? episodesIn(view.seasons) : [];
  const { cast, directors, writers, creators } = view.credits;
  const people = [cast, directors, writers, creators].map((group) => group.map(({ id }) => id));

  return {
    episodeCount: episodes.length,
    trailerKeys: view.trailers.map((trailer) => trailer.key),
    ratings: digestOf(inTenths(view.score), view.externalRatings.map(shownRating)),
    dates: digestOf(
      view.releaseDate,
      view.isReleaseYearOnly,
      isShow
        ? view.premiereDate
        : [
            view.upcomingRelease?.date,
            view.upcomingRelease?.kind,
            view.theatricalReleaseDate,
            view.digitalReleaseDate,
          ],
    ),
    names: digestOf(view.title, view.originalTitle, view.englishTitle),
    overview: digestOf(view.overview),
    pictures: digestOf(view.posterUrl, view.backdropUrl, view.mobileBackdropUrl),
    people: digestOf(people, view.castCount),
    episodes: digestOf(
      episodes.map(episodeFacts),
      isShow && [view.seasonCount, view.episodeCount, view.lastAirDate],
    ),
    rest: digestOf(
      view.year,
      view.tagline,
      view.ageRating,
      view.stills,
      view.genres,
      view.status,
      view.upcoming,
      isShow || [view.runtimeMinutes, view.budget, view.revenue],
    ),
  };
}
