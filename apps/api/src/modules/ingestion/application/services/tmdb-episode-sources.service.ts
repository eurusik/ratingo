import { Injectable } from '@nestjs/common';

import { ENGLISH_LANGUAGE } from '@/common/constants';
import { SPECIALS_SEASON_NUMBER } from '@/modules/ingestion/domain/constants/episode-details.constants';
import { type TmdbSeasonsFetch } from '@/modules/ingestion/domain/models/episode-sources.model';
import { TmdbAdapter } from '@/modules/tmdb/public';

function withoutSpecials(seasons: readonly number[]): number[] {
  return seasons.filter((season) => season > SPECIALS_SEASON_NUMBER);
}

@Injectable()
export class TmdbEpisodeSourcesService {
  constructor(private readonly tmdbAdapter: TmdbAdapter) {}

  async fetchLocalized(tmdbId: number, ourSeasons: readonly number[]): Promise<TmdbSeasonsFetch> {
    const requested = withoutSpecials(ourSeasons);
    const requestedFetch = await this.tmdbAdapter.getSeasonsEpisodes(tmdbId, requested);
    const unrequested = withoutSpecials(requestedFetch.listedSeasons).filter(
      (season) => !requested.includes(season),
    );
    if (unrequested.length === 0) {
      return {
        episodes: requestedFetch.episodesBySeason,
        failedSeasons: requestedFetch.failedSeasons,
      };
    }

    const unrequestedFetch = await this.tmdbAdapter.getSeasonsEpisodes(tmdbId, unrequested);
    return {
      episodes: new Map([...requestedFetch.episodesBySeason, ...unrequestedFetch.episodesBySeason]),
      failedSeasons: [...requestedFetch.failedSeasons, ...unrequestedFetch.failedSeasons],
    };
  }

  async fetchEnglish(tmdbId: number, seasons: readonly number[]): Promise<TmdbSeasonsFetch> {
    const requested = withoutSpecials(seasons);
    if (requested.length === 0) return { episodes: new Map(), failedSeasons: [] };
    const english = await this.tmdbAdapter.getSeasonsEpisodes(tmdbId, requested, ENGLISH_LANGUAGE);
    return { episodes: english.episodesBySeason, failedSeasons: english.failedSeasons };
  }
}
