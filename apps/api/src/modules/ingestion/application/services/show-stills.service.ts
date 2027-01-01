import { Inject, Injectable } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { ExternalApiException } from '@/common/exceptions/external-api.exception';
import { type PairedTmdbSeasons } from '@/modules/ingestion/domain/models/episode-sources.model';
import {
  EPISODE_ALIGNMENT_REPOSITORY,
  type IEpisodeAlignmentRepository,
} from '@/modules/ingestion/domain/repositories/episode-alignment.repository.interface';
import { toShowStills } from '@/modules/ingestion/domain/show-stills';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import { type TitleStill } from '@/modules/shared/contracts';

import { TmdbEpisodeSourcesService } from './tmdb-episode-sources.service';

const FIRST_SEASON = 1;

@Injectable()
export class ShowStillsService {
  constructor(
    private readonly tmdbEpisodeSources: TmdbEpisodeSourcesService,
    @Inject(EPISODE_ALIGNMENT_REPOSITORY)
    private readonly alignments: IEpisodeAlignmentRepository,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async fetch(tmdbId: number): Promise<TitleStill[]> {
    const fetched = await this.tmdbEpisodeSources.fetchLocalized(tmdbId, [FIRST_SEASON]);
    const showId = await this.alignments.findShowId(tmdbId);
    const alignment = showId ? await this.alignments.find(showId) : null;
    return this.collect(tmdbId, { ...fetched, pairs: alignment?.pairs ?? [] });
  }

  collect(tmdbId: number, { episodes, failedSeasons, pairs }: PairedTmdbSeasons): TitleStill[] {
    if (failedSeasons.length > 0) {
      throw new ExternalApiException(
        ErrorCode.TMDB_API_ERROR,
        'TMDB seasons request failed while collecting stills',
        { tmdbId, failedSeasons },
      );
    }
    return toShowStills({ seasons: episodes, pairs, now: this.clock.now() });
  }
}
