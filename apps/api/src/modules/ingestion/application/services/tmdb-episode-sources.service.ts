import { Injectable } from '@nestjs/common';

import { ENGLISH_LANGUAGE } from '@/common/constants';
import { seasonsNeedingEnglishTitles } from '@/modules/ingestion/domain/episode-pairing';
import {
  type PairableEpisodesBySeason,
  type TmdbEpisodeSources,
} from '@/modules/ingestion/domain/models/episode-sources.model';
import { TmdbAdapter } from '@/modules/tmdb/public';

@Injectable()
export class TmdbEpisodeSourcesService {
  constructor(private readonly tmdbAdapter: TmdbAdapter) {}

  async fetch(
    tmdbId: number,
    episodesBySeason: PairableEpisodesBySeason,
  ): Promise<TmdbEpisodeSources> {
    const localized = await this.tmdbAdapter.getSeasonsEpisodes(tmdbId, [
      ...episodesBySeason.keys(),
    ]);
    const needEnglish = seasonsNeedingEnglishTitles(episodesBySeason, localized.episodesBySeason);
    if (needEnglish.length === 0) {
      return {
        episodes: { localized: localized.episodesBySeason, english: new Map() },
        failedSeasons: localized.failedSeasons,
      };
    }

    const english = await this.tmdbAdapter.getSeasonsEpisodes(
      tmdbId,
      needEnglish,
      ENGLISH_LANGUAGE,
    );
    return {
      episodes: { localized: localized.episodesBySeason, english: english.episodesBySeason },
      failedSeasons: [...localized.failedSeasons, ...english.failedSeasons],
    };
  }
}
