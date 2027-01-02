import slugify from 'slugify';

import { DEFAULT_REGION, ENGLISH_LANGUAGE_CODE } from '@/common/constants';
import { AVAILABILITY_REGIONS, FALLBACK_REGION } from '@/common/constants/region.constants';
import { MediaType } from '@/common/enums/media-type.enum';
import { VideoSiteEnum, VideoTypeEnum, VideoLanguageEnum } from '@/common/enums/video.enum';
import { middayUtcOfCalendarDate } from '@/common/utils/date.util';
import { generateSlug } from '@/common/utils/slug.util';
import {
  type NormalizedEpisode,
  type NormalizedMedia,
  type NormalizedVideo,
  type Credits,
  type CastMember,
  type CrewMember,
  type WatchProvidersMap,
  type WatchProvider,
} from '@/modules/shared/contracts';
import { pickUkrainianText } from '@/modules/shared/episode-text';

import { ALT_TITLE_COUNTRIES, MAX_ALT_TITLES } from '../constants/alt-title.constants';
import {
  type TmdbMediaResponse,
  type TmdbMovieResponse,
  type TmdbShowResponse,
  type TmdbAlternativeTitle,
  type TmdbTranslations,
  type TmdbCastMember,
  type TmdbCrewMember,
  type TmdbCreator,
  type TmdbVideo,
  type TmdbWatchProvider,
  type TmdbSeason,
  type TmdbSeasonDetailResponse,
  type TmdbAggregateCrewMember,
} from '../types/tmdb-api.types';
import {
  normalizeOriginCountries,
  normalizeOriginalLanguage,
} from '../utils/normalize-metadata.util';

import { movieCertifications, showCertifications } from './tmdb-certification.mapper';
import { extractFullCredits } from './tmdb-full-credits.mapper';
import { toTitleStills } from './tmdb-stills.mapper';

// TMDB mapper constants
const CAST_LIMIT = 10;
const WRITERS_LIMIT = 6;
const DIRECTOR_JOB = 'Director';
const CREATOR_JOB = 'Creator';
const WRITER_JOBS: ReadonlySet<string> = new Set([
  'Screenplay',
  'Writer',
  'Story',
  'Novel',
  'Teleplay',
]);
const VIDEOS_LIMIT = 3;
const RELEASE_TYPE_THEATRICAL = 3;
const RELEASE_TYPE_DIGITAL = 4;
const DEFAULT_ORDER_FALLBACK = 999;

/**
 * Pure utility class to transform raw TMDB JSON responses into the internal NormalizedMedia format.
 * Handles type-specific mapping (Movie vs Show) and slug generation.
 */
export class TmdbMapper {
  /**
   * Converts raw TMDB API response to our Domain Model.
   * Returns null only if title is missing (essential for identification).
   * Missing overview is acceptable - we preserve other metadata (origin, language, etc.)
   */
  static toSeasonEpisodes(data: TmdbSeasonDetailResponse): NormalizedEpisode[] {
    if (!Array.isArray(data.episodes)) return [];

    return data.episodes.map((ep) => ({
      tmdbId: ep.id,
      number: ep.episode_number,
      title: ep.name,
      overview: ep.overview || null,
      airDate: ep.air_date ? middayUtcOfCalendarDate(ep.air_date) : null,
      airDateDayOnly: true,
      runtime: ep.runtime ?? null,
      stillPath: ep.still_path || null,
      rating: ep.vote_average > 0 ? ep.vote_average : null,
    }));
  }

  static toDomain(data: TmdbMediaResponse, type: MediaType): NormalizedMedia | null {
    const isMovie = type === MediaType.MOVIE;
    const title = isMovie ? (data as TmdbMovieResponse).title : (data as TmdbShowResponse).name;
    const originalTitle = isMovie
      ? (data as TmdbMovieResponse).original_title
      : (data as TmdbShowResponse).original_name;

    // Only title is required - overview can be empty
    // This ensures we don't lose originCountries/originalLanguage for items without localized overview
    if (!title || title.trim() === '') {
      return null;
    }

    const media: NormalizedMedia = {
      externalIds: {
        tmdbId: data.id,
        imdbId:
          data.external_ids?.imdb_id ||
          (isMovie ? (data as TmdbMovieResponse).imdb_id : null) ||
          null,
      },
      type,
      title,
      originalTitle,
      overview: data.overview || null,
      tagline: data.tagline === undefined ? undefined : pickUkrainianText(data.tagline),
      ...(isMovie
        ? movieCertifications(data as TmdbMovieResponse)
        : showCertifications(data as TmdbShowResponse)),
      slug: generateSlug(
        isMovie ? (data as TmdbMovieResponse).title : (data as TmdbShowResponse).name,
        data.id,
      ),

      posterPath: data.poster_path || null,
      backdropPath: data.backdrop_path || null,

      rating: data.vote_average || 0,
      voteCount: data.vote_count || 0,
      popularity: data.popularity || 0,

      releaseDate: (
        isMovie
          ? (data as TmdbMovieResponse).release_date
          : (data as TmdbShowResponse).first_air_date
      )
        ? new Date(
            isMovie
              ? (data as TmdbMovieResponse).release_date!
              : (data as TmdbShowResponse).first_air_date!,
          )
        : null,
      status: (data as TmdbMovieResponse | TmdbShowResponse).status || null,
      isAdult: data.adult || false,

      // Origin metadata for catalog policy
      // Movies: production_countries, Shows: origin_country
      originCountries: normalizeOriginCountries(
        isMovie
          ? (data as TmdbMovieResponse).production_countries?.map((c) => c.iso_3166_1)
          : (data as TmdbShowResponse).origin_country,
      ),
      originalLanguage: normalizeOriginalLanguage(data.original_language),

      genres: (data.genres ?? []).map((g) => ({
        tmdbId: g.id,
        name: g.name,
        slug: this.generateGenreSlug(g.name),
      })),

      videos: this.extractVideos(data),
      stills: isMovie && data.images?.backdrops ? toTitleStills(data.images.backdrops) : undefined,
      credits: this.extractCredits(data, type),
      fullCredits: extractFullCredits(data, type),
      watchProvidersRaw: this.extractProviders(data),
      alternativeTitles: this.extractAlternativeTitles(data, type, title, originalTitle),

      details: {},
    };

    if (isMovie) {
      const movieData = data as TmdbMovieResponse;
      const releaseDates = this.extractReleaseDates(movieData);
      media.details = {
        runtime: movieData.runtime,
        budget: movieData.budget,
        revenue: movieData.revenue,
        status: movieData.status || null,
        theatricalReleaseDate: releaseDates.theatricalReleaseDate,
        digitalReleaseDate: releaseDates.digitalReleaseDate,
        releases: releaseDates.releases,
      };
    } else {
      const showData = data as TmdbShowResponse;
      media.details = {
        totalSeasons: showData.number_of_seasons,
        totalEpisodes: showData.number_of_episodes,
        lastAirDate: showData.last_air_date ? new Date(showData.last_air_date) : null,
        status: showData.status || null,
        seasons: this.extractSeasons(showData.seasons),
      };
    }

    return media;
  }

  private static generateGenreSlug(text: string): string {
    if (!text) return '';
    return slugify(text, {
      lower: true,
      strict: true,
      locale: 'uk',
    });
  }

  /**
   * Extracts alternative titles from TMDB API response.
   * Filters by relevant countries (UA, US, RU, GB + origin country),
   * deduplicates against primary title/originalTitle, caps at MAX_ALT_TITLES.
   */
  static extractAlternativeTitles(
    data: TmdbMediaResponse,
    type: MediaType,
    title: string,
    originalTitle: string | null,
  ): string[] {
    const isMovie = type === MediaType.MOVIE;
    const altTitlesData = data.alternative_titles;
    if (!altTitlesData) return [];

    // Movies use { titles: [...] }, Shows use { results: [...] }
    const rawTitles: TmdbAlternativeTitle[] = isMovie
      ? (altTitlesData.titles ?? [])
      : (altTitlesData.results ?? []);

    if (rawTitles.length === 0) return [];

    // Include origin country titles
    const originCountries = isMovie
      ? ((data as TmdbMovieResponse).production_countries?.map((c) => c.iso_3166_1) ?? [])
      : ((data as TmdbShowResponse).origin_country ?? []);

    const allowedCountries = new Set([...ALT_TITLE_COUNTRIES, ...originCountries]);

    // Deduplicate against primary title and original_title
    const existingTitles = new Set(
      [title, originalTitle].filter(Boolean).map((t) => t!.toLowerCase().trim()),
    );

    const result: string[] = [];
    const seen = new Set<string>();

    for (const entry of rawTitles) {
      if (!allowedCountries.has(entry.iso_3166_1)) continue;
      const normalized = entry.title?.trim();
      if (!normalized) continue;
      const lower = normalized.toLowerCase();
      if (existingTitles.has(lower) || seen.has(lower)) continue;
      seen.add(lower);
      result.push(normalized);
      if (result.length >= MAX_ALT_TITLES) break;
    }

    return result;
  }

  /**
   * Extracts theatrical and digital release dates from TMDB release_dates.
   * Priority: US > UA > first available country.
   * TMDB release types: 1=Premiere, 2=Theatrical (limited), 3=Theatrical, 4=Digital, 5=Physical, 6=TV
   */
  private static extractReleaseDates(data: TmdbMovieResponse): {
    theatricalReleaseDate: Date | null;
    digitalReleaseDate: Date | null;
    releases: Array<{ country: string; type: number; date: string; certification?: string }>;
  } {
    const releaseDates = data.release_dates?.results;
    if (!Array.isArray(releaseDates) || releaseDates.length === 0) {
      return { theatricalReleaseDate: null, digitalReleaseDate: null, releases: [] };
    }

    // Flatten all releases with country info
    const allReleases: Array<{
      country: string;
      type: number;
      date: string;
      certification?: string;
    }> = [];

    for (const countryData of releaseDates) {
      const country = countryData.iso_3166_1;
      for (const release of countryData.release_dates ?? []) {
        allReleases.push({
          country,
          type: release.type,
          date: release.release_date,
          certification: release.certification || undefined,
        });
      }
    }

    // Priority countries for finding primary release dates
    const priorityCountries = [FALLBACK_REGION, DEFAULT_REGION];

    // Find theatrical release (type 3) - prioritize US/UA
    let theatricalReleaseDate: Date | null = null;
    for (const country of priorityCountries) {
      const theatrical = allReleases.find(
        (r) => r.country === country && r.type === RELEASE_TYPE_THEATRICAL,
      );
      if (theatrical) {
        theatricalReleaseDate = new Date(theatrical.date);
        break;
      }
    }
    // Fallback to any theatrical release
    if (!theatricalReleaseDate) {
      const anyTheatrical = allReleases.find((r) => r.type === RELEASE_TYPE_THEATRICAL);
      if (anyTheatrical) {
        theatricalReleaseDate = new Date(anyTheatrical.date);
      }
    }

    // Find digital release (type 4) - prioritize US/UA
    let digitalReleaseDate: Date | null = null;
    for (const country of priorityCountries) {
      const digital = allReleases.find(
        (r) => r.country === country && r.type === RELEASE_TYPE_DIGITAL,
      );
      if (digital) {
        digitalReleaseDate = new Date(digital.date);
        break;
      }
    }
    // Fallback to any digital release
    if (!digitalReleaseDate) {
      const anyDigital = allReleases.find((r) => r.type === RELEASE_TYPE_DIGITAL);
      if (anyDigital) {
        digitalReleaseDate = new Date(anyDigital.date);
      }
    }

    // Filter releases to only UA/US to reduce data size
    const filteredReleases = allReleases.filter(
      (r) => r.country === DEFAULT_REGION || r.country === FALLBACK_REGION,
    );

    return {
      theatricalReleaseDate,
      digitalReleaseDate,
      releases: filteredReleases,
    };
  }

  private static extractCredits(data: TmdbMediaResponse, type: MediaType): Credits {
    if (type === MediaType.MOVIE) {
      const movieData = data as TmdbMovieResponse;
      return {
        cast: this.processCast(movieData.credits?.cast ?? [], true),
        crew: this.extractMovieCrew(movieData.credits?.crew ?? []),
      };
    }

    const showData = data as TmdbShowResponse;
    return {
      cast: this.processCast(showData.aggregate_credits?.cast ?? [], false),
      crew: this.extractShowCrew(showData),
    };
  }

  private static extractMovieCrew(rawCrew: TmdbCrewMember[]): CrewMember[] {
    const directors = new Map<string, CrewMember>();
    const writers = new Map<string, CrewMember>();

    for (const member of rawCrew) {
      if (member.job === DIRECTOR_JOB) {
        this.addCrewMember(directors, member, DIRECTOR_JOB);
      } else if (WRITER_JOBS.has(member.job)) {
        this.addCrewMember(writers, member, member.job);
      }
    }

    return [...directors.values(), ...Array.from(writers.values()).slice(0, WRITERS_LIMIT)];
  }

  private static extractShowCrew(showData: TmdbShowResponse): CrewMember[] {
    const creators = new Map<string, CrewMember>();
    if (Array.isArray(showData.created_by)) {
      showData.created_by.forEach((c) => this.addCrewMember(creators, c, CREATOR_JOB));
    }

    const writers = this.extractShowWriters(
      (showData.aggregate_credits?.crew ?? []) as TmdbAggregateCrewMember[],
    );

    return [...creators.values(), ...writers];
  }

  private static processCast(rawCast: TmdbCastMember[], isMovie: boolean): CastMember[] {
    return rawCast
      .sort((a: TmdbCastMember, b: TmdbCastMember) => {
        const orderA = a.order ?? DEFAULT_ORDER_FALLBACK;
        const orderB = b.order ?? DEFAULT_ORDER_FALLBACK;
        return orderA - orderB;
      })
      .slice(0, CAST_LIMIT)
      .map((c: TmdbCastMember, index: number) => ({
        tmdbId: c.id,
        name: c.name,
        character: isMovie ? (c.character ?? '') : c.roles?.[0]?.character || 'Unknown',
        profilePath: c.profile_path,
        order: c.order ?? index,
      }));
  }

  private static extractShowWriters(rawCrew: TmdbAggregateCrewMember[]): CrewMember[] {
    const writers: Array<{ member: CrewMember; episodeCount: number }> = [];

    for (const person of rawCrew) {
      const writerJobs = (person.jobs ?? []).filter((j) => WRITER_JOBS.has(j.job));
      if (writerJobs.length === 0) continue;

      const mainJob = writerJobs.reduce((best, j) =>
        (j.episode_count ?? 0) > (best.episode_count ?? 0) ? j : best,
      );
      writers.push({
        member: {
          tmdbId: person.id,
          name: person.name,
          job: mainJob.job,
          department: person.department || 'Writing',
          profilePath: person.profile_path,
        },
        episodeCount: writerJobs.reduce((sum, j) => sum + (j.episode_count ?? 0), 0),
      });
    }

    return writers
      .sort((a, b) => b.episodeCount - a.episodeCount)
      .slice(0, WRITERS_LIMIT)
      .map((w) => w.member);
  }

  private static addCrewMember(
    map: Map<string, CrewMember>,
    c: TmdbCrewMember | TmdbCreator,
    job: string,
  ) {
    const key = `${c.id}:${job}`;
    if (map.has(key)) return;

    const defaultDepartment = job === CREATOR_JOB || WRITER_JOBS.has(job) ? 'Writing' : 'Directing';
    const department = 'department' in c && c.department ? c.department : defaultDepartment;

    map.set(key, {
      tmdbId: c.id,
      name: c.name,
      job,
      department,
      profilePath: c.profile_path,
    });
  }

  /**
   * Extracts seasons from TMDB API response.
   * Filters out "Specials" (season 0) and maps to NormalizedSeason format.
   */
  private static extractSeasons(seasons: TmdbSeason[] | undefined): Array<{
    tmdbId: number;
    number: number;
    name: string | null;
    overview: string | null;
    posterPath: string | null;
    airDate: Date | null;
    episodeCount: number | undefined;
    episodes: [];
  }> {
    if (!Array.isArray(seasons) || seasons.length === 0) {
      return [];
    }

    return seasons
      .filter((s: TmdbSeason) => s.season_number > 0) // Exclude "Specials" (season 0)
      .map((s: TmdbSeason) => ({
        tmdbId: s.id,
        number: s.season_number,
        name: s.name || null,
        overview: s.overview || null,
        posterPath: s.poster_path || null,
        airDate: s.air_date ? new Date(s.air_date) : null,
        episodeCount: s.episode_count || undefined,
        episodes: [], // Episodes are fetched separately via Trakt
      }));
  }

  private static extractVideos(data: TmdbMediaResponse): NormalizedVideo[] {
    const results = data.videos?.results;
    if (!Array.isArray(results) || results.length === 0) {
      return [];
    }

    return results
      .filter(
        (v: TmdbVideo) =>
          v.site === VideoSiteEnum.YOUTUBE &&
          (v.type === VideoTypeEnum.TRAILER || v.type === VideoTypeEnum.TEASER) &&
          (v.iso_639_1 === VideoLanguageEnum.EN || v.iso_639_1 === VideoLanguageEnum.UK),
      )
      .sort((a: TmdbVideo, b: TmdbVideo) => {
        // Language Priority: UK > Others
        const isUkA = a.iso_639_1 === VideoLanguageEnum.UK;
        const isUkB = b.iso_639_1 === VideoLanguageEnum.UK;
        if (isUkA !== isUkB) {
          return isUkA ? -1 : 1;
        }

        // Type Priority: Trailer > Teaser
        if (a.type !== b.type) {
          return a.type === VideoTypeEnum.TRAILER ? -1 : 1;
        }

        // Official Priority: Official > Non-Official
        if (a.official !== b.official) {
          return a.official ? -1 : 1;
        }

        // Date Priority: Newest > Oldest
        const dateA = new Date(a.published_at).getTime();
        const dateB = new Date(b.published_at).getTime();
        return dateB - dateA;
      })
      .slice(0, VIDEOS_LIMIT) // Take top 3
      .map((v: TmdbVideo) => ({
        key: v.key,
        name: v.name,
        site: v.site as VideoSiteEnum,
        type: v.type as VideoTypeEnum,
        official: v.official,
        language: v.iso_639_1 as VideoLanguageEnum,
        country: v.iso_3166_1 || FALLBACK_REGION,
      }));
  }

  /** Allowed regions for watch providers - UA primary, US fallback */
  private static readonly ALLOWED_REGIONS = [...AVAILABILITY_REGIONS];

  private static extractProviders(data: TmdbMediaResponse): WatchProvidersMap | null {
    const results = data['watch/providers']?.results;
    if (!results || typeof results !== 'object') return null;

    const map: WatchProvidersMap = {};

    for (const region of this.ALLOWED_REGIONS) {
      const entry = results[region];
      if (!entry) continue;

      map[region] = {
        link: entry.link ?? null,
        flatrate: this.mapProviderList(entry.flatrate),
        rent: this.mapProviderList(entry.rent),
        buy: this.mapProviderList(entry.buy),
        ads: this.mapProviderList(entry.ads),
        free: this.mapProviderList(entry.free),
      };
    }

    return Object.keys(map).length > 0 ? map : null;
  }

  private static mapProviderList(
    list: TmdbWatchProvider[] | undefined,
  ): WatchProvider[] | undefined {
    if (!Array.isArray(list) || list.length === 0) return undefined;
    return list.map((p: TmdbWatchProvider) => ({
      providerId: p.provider_id,
      name: p.provider_name,
      logoPath: p.logo_path,
      displayPriority: p.display_priority,
    }));
  }
}

const PREFERRED_ENGLISH_REGION = 'US';

export function englishTitleFromTranslations(
  translations: TmdbTranslations | null | undefined,
): string | null {
  const english = (translations?.translations ?? []).filter(
    ({ iso_639_1 }) => iso_639_1 === ENGLISH_LANGUAGE_CODE,
  );
  const ordered = [
    ...english.filter(({ iso_3166_1 }) => iso_3166_1 === PREFERRED_ENGLISH_REGION),
    ...english.filter(({ iso_3166_1 }) => iso_3166_1 !== PREFERRED_ENGLISH_REGION),
  ];
  for (const { data } of ordered) {
    const name = (data?.title ?? data?.name)?.trim();
    if (name) return name;
  }
  return null;
}
