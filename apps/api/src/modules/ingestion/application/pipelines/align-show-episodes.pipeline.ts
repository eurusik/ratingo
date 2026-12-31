import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { Queue } from 'bullmq';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { ExternalApiException } from '@/common/exceptions/external-api.exception';
import { formatUtcDayId } from '@/common/utils/date.util';
import { SourceValuesService } from '@/modules/fixes/public';
import {
  alignableTvMazeSchedule,
  storedSeasonNumbers,
} from '@/modules/ingestion/domain/alignable-episodes';
import { EPISODE_ALIGNMENT_VERSION } from '@/modules/ingestion/domain/constants/episode-alignment.constants';
import { realignedDetailsUpdates } from '@/modules/ingestion/domain/episode-backfill-plan';
import { twinsForStoredEpisodes } from '@/modules/ingestion/domain/episode-twins';
import { type ScheduledEpisode } from '@/modules/ingestion/domain/ports/episode-schedule.port';
import {
  EPISODE_ALIGNMENT_REPOSITORY,
  type IEpisodeAlignmentRepository,
} from '@/modules/ingestion/domain/repositories/episode-alignment.repository.interface';
import {
  EPISODE_DETAILS_BACKFILL_REPOSITORY,
  type IEpisodeDetailsBackfillRepository,
} from '@/modules/ingestion/domain/repositories/episode-details-backfill.repository.interface';
import {
  BACKFILL_EPISODE_DETAILS_BATCH_SIZE,
  INGESTION_QUEUE,
} from '@/modules/ingestion/ingestion.constants';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import { type AlignShowEpisodesJobData } from '@/modules/shared/contracts';

import { alignShowEpisodesJob } from '../helpers/align-show-episodes-job';
import { EpisodeAlignmentService } from '../services/episode-alignment.service';
import { TvMazeEnrichmentService } from '../services/tvmaze-enrichment.service';

@Injectable()
export class AlignShowEpisodesPipeline {
  private readonly logger = new Logger(AlignShowEpisodesPipeline.name);

  constructor(
    @Inject(EPISODE_DETAILS_BACKFILL_REPOSITORY)
    private readonly episodes: IEpisodeDetailsBackfillRepository,
    @Inject(EPISODE_ALIGNMENT_REPOSITORY)
    private readonly alignments: IEpisodeAlignmentRepository,
    @InjectQueue(INGESTION_QUEUE)
    private readonly queue: Queue,
    private readonly episodeAlignment: EpisodeAlignmentService,
    private readonly tvMaze: TvMazeEnrichmentService,
    private readonly sourceValues: SourceValuesService,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async dispatch(): Promise<void> {
    const day = formatUtcDayId(this.clock.now());
    let cursor: string | undefined;
    let queued = 0;

    for (;;) {
      const rows = await this.alignments.findOutdated(
        { cursor, limit: BACKFILL_EPISODE_DETAILS_BATCH_SIZE },
        EPISODE_ALIGNMENT_VERSION,
      );
      if (rows.length === 0) break;

      await this.queue.addBulk(
        rows.map(({ showId, tmdbId }) => alignShowEpisodesJob(showId, tmdbId, day)),
      );
      queued += rows.length;
      cursor = rows.at(-1)?.showId;
    }

    this.logger.log({ message: 'Episode alignment dispatched', queued });
  }

  async processItem({ showId, tmdbId }: AlignShowEpisodesJobData): Promise<void> {
    const tvMazeEpisodes = await this.findTvMazeEpisodes(showId);
    if (tvMazeEpisodes.length === 0) {
      await this.episodeAlignment.markUnaligned(showId);
      this.logger.debug({ message: 'Episode alignment skipped without TVMaze', showId });
      return;
    }

    const stored = await this.episodes.findEpisodes(showId);
    const resolved = await this.episodeAlignment.align({
      showId,
      tmdbId,
      seasons: storedSeasonNumbers(stored),
      ours: alignableTvMazeSchedule(tvMazeEpisodes, stored),
      realign: true,
    });
    if (resolved.failedSeasons.length > 0) {
      throw new ExternalApiException(
        ErrorCode.TMDB_API_ERROR,
        'TMDB seasons request failed during episode alignment',
        { tmdbId, failedSeasons: resolved.failedSeasons },
      );
    }

    const updates = realignedDetailsUpdates(
      stored,
      tvMazeEpisodes,
      twinsForStoredEpisodes(stored, resolved.records, resolved.localized),
      this.clock.now().getTime(),
    );
    const applied = await this.episodes.updateEpisodeDetails(updates);
    if (resolved.pending) await this.episodeAlignment.save(showId, resolved.pending);
    this.logger.debug({
      message: 'Episodes aligned',
      showId,
      pairs: resolved.records.length,
      planned: updates.length,
      applied,
    });
  }

  private async findTvMazeEpisodes(showId: string): Promise<ScheduledEpisode[]> {
    const show = await this.alignments.findTvMazeLookup(showId);
    if (!show) return [];
    const sourceTitles = await this.sourceValues.findOriginalTitles([show.mediaItemId]);
    return this.tvMaze.findEpisodes({
      ...show,
      sourceOriginalTitle: sourceTitles.get(show.mediaItemId),
    });
  }
}
