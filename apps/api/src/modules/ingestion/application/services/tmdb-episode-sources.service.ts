import { Injectable } from '@nestjs/common';

import { ENGLISH_LANGUAGE } from '@/common/constants';
import { SPECIALS_SEASON_NUMBER } from '@/modules/ingestion/domain/constants/episode-details.constants';
import { type TmdbSeasonsFetch } from '@/modules/ingestion/domain/models/episode-sources.model';
import { TmdbAdapter } from '@/modules/tmdb/public';

function regular(seasons: readonly number[]): number[] {
  return seasons.filter((season) => season > SPECIALS_SEASON_NUMBER);
}

@Injectable()
export class TmdbEpisodeSourcesService {
  constructor(private readonly tmdbAdapter: TmdbAdapter) {}

  async fetchLocalized(tmdbId: number, ourSeasons: readonly number[]): Promise<TmdbSeasonsFetch> {
    const requested = regular(ourSeasons);
    const first = await this.tmdbAdapter.getSeasonsEpisodes(tmdbId, requested);
    const unrequested = regular(first.listedSeasons).filter(
      (season) => !requested.includes(season),
    );
    if (unrequested.length === 0) {
      return { episodes: first.episodesBySeason, failedSeasons: first.failedSeasons };
    }

    const rest = await this.tmdbAdapter.getSeasonsEpisodes(tmdbId, unrequested);
    return {
      episodes: new Map([...first.episodesBySeason, ...rest.episodesBySeason]),
      failedSeasons: [...first.failedSeasons, ...rest.failedSeasons],
    };
  }

  async fetchEnglish(tmdbId: number, seasons: readonly number[]): Promise<TmdbSeasonsFetch> {
    const requested = regular(seasons);
    if (requested.length === 0) return { episodes: new Map(), failedSeasons: [] };
    const english = await this.tmdbAdapter.getSeasonsEpisodes(tmdbId, requested, ENGLISH_LANGUAGE);
    return { episodes: english.episodesBySeason, failedSeasons: english.failedSeasons };
  }
}
