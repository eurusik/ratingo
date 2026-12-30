import { Inject, Injectable } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { ExternalApiException } from '@/common/exceptions/external-api.exception';
import { alignableTmdbEpisodes } from '@/modules/ingestion/domain/alignable-episodes';
import { alignEpisodes } from '@/modules/ingestion/domain/episode-alignment';
import { type EpisodesBySeason } from '@/modules/ingestion/domain/models/episode-sources.model';
import { type RenumberedEpisode } from '@/modules/ingestion/domain/models/normalized-media.model';
import {
  type SeasonLayoutFacts,
  type SeasonPlan,
  type SeasonSources,
} from '@/modules/ingestion/domain/models/season-layout.model';
import { renumberedEpisodes } from '@/modules/ingestion/domain/renumbered-episodes';
import {
  EPISODE_ALIGNMENT_REPOSITORY,
  type IEpisodeAlignmentRepository,
} from '@/modules/ingestion/domain/repositories/episode-alignment.repository.interface';
import {
  chooseSeasonPlan,
  needsComparison,
  sharedSeasonPlan,
} from '@/modules/ingestion/domain/season-layout';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

import { TmdbEpisodeSourcesService } from './tmdb-episode-sources.service';

export interface ResolvedSeasonPlan {
  plan: SeasonPlan;
  renumbered: RenumberedEpisode[];
  tmdbEpisodes: EpisodesBySeason;
}

@Injectable()
export class SeasonLayoutService {
  constructor(
    private readonly tmdbSources: TmdbEpisodeSourcesService,
    @Inject(EPISODE_ALIGNMENT_REPOSITORY)
    private readonly repository: IEpisodeAlignmentRepository,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async resolve(tmdbId: number, sources: SeasonSources): Promise<ResolvedSeasonPlan> {
    const stored =
      sources.contestedSeasons.length > 0 ? await this.repository.findPlacedEpisodes(tmdbId) : [];
    if (!needsComparison(sources, stored)) {
      return { plan: sharedSeasonPlan(sources), renumbered: [], tmdbEpisodes: new Map() };
    }

    const localized = await this.tmdbSources.fetchLocalized(tmdbId, sources.tmdbSeasons);
    this.requireEverySeason(tmdbId, localized.failedSeasons);
    const english = await this.tmdbSources.fetchEnglish(tmdbId, [...localized.episodes.keys()]);
    this.requireEverySeason(tmdbId, english.failedSeasons);

    const tmdb = alignableTmdbEpisodes(localized.episodes, english.episodes);
    const facts: SeasonLayoutFacts = {
      ...sources,
      tmdb,
      pairs: alignEpisodes(sources.tvMaze, tmdb).pairs,
      stored,
      nowMs: this.clock.now().getTime(),
    };
    const plan = chooseSeasonPlan(facts);
    return {
      plan,
      renumbered: renumberedEpisodes(plan, facts),
      tmdbEpisodes: localized.episodes,
    };
  }

  private requireEverySeason(tmdbId: number, failedSeasons: readonly number[]): void {
    if (failedSeasons.length === 0) return;
    throw new ExternalApiException(
      ErrorCode.TMDB_API_ERROR,
      'TMDB seasons request failed while choosing the season layout',
      { tmdbId, failedSeasons },
    );
  }
}
