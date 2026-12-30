import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { Queue } from 'bullmq';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { ExternalApiException } from '@/common/exceptions/external-api.exception';
import { formatUtcDayId } from '@/common/utils/date.util';
import { SourceValuesService } from '@/modules/fixes/public';
import {
  hasTvMazeEpisodes,
  isTvMazeNameMatch,
  originalTitleFills,
  seasonsWithTmdbEpisodes,
} from '@/modules/ingestion/domain/episode-original-title';
import { buildEpisodeOriginalTitlesBackfillJobId } from '@/modules/ingestion/domain/job-ids';
import {
  EPISODE_SCHEDULE_PORT,
  type EpisodeSchedulePort,
  type ScheduledEpisode,
} from '@/modules/ingestion/domain/ports/episode-schedule.port';
import {
  EPISODE_ORIGINAL_TITLES_REPOSITORY,
  type IEpisodeOriginalTitlesRepository,
} from '@/modules/ingestion/domain/repositories/episode-original-titles.repository.interface';
import {
  BACKFILL_EPISODE_ORIGINAL_TITLES_BATCH_SIZE,
  BACKFILL_EPISODE_ORIGINAL_TITLES_JOB_PRIORITY,
  INGESTION_QUEUE,
  IngestionJob,
} from '@/modules/ingestion/ingestion.constants';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import { type BackfillEpisodeOriginalTitlesJobData } from '@/modules/shared/contracts';

import { TmdbEpisodeSourcesService } from '../services/tmdb-episode-sources.service';

function withSourceTitle(sourceTitle: string | undefined, titles: readonly string[]): string[] {
  return [...new Set(sourceTitle === undefined ? titles : [sourceTitle, ...titles])];
}

@Injectable()
export class BackfillEpisodeOriginalTitlesPipeline {
  private readonly logger = new Logger(BackfillEpisodeOriginalTitlesPipeline.name);

  constructor(
    @Inject(EPISODE_ORIGINAL_TITLES_REPOSITORY)
    private readonly repository: IEpisodeOriginalTitlesRepository,
    @InjectQueue(INGESTION_QUEUE)
    private readonly queue: Queue,
    private readonly tmdbEpisodeSources: TmdbEpisodeSourcesService,
    @Inject(EPISODE_SCHEDULE_PORT)
    private readonly episodeSchedule: EpisodeSchedulePort,
    private readonly sourceValues: SourceValuesService,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async dispatch(): Promise<void> {
    const copied = await this.repository.copyUntranslatedTvMazeTitles();
    const day = formatUtcDayId(this.clock.now());
    let cursor: string | undefined;
    let queued = 0;

    for (;;) {
      const rows = await this.repository.findCandidates({
        cursor,
        limit: BACKFILL_EPISODE_ORIGINAL_TITLES_BATCH_SIZE,
      });
      if (rows.length === 0) break;

      const sourceTitles = await this.sourceValues.findOriginalTitles(
        rows.map(({ mediaItemId }) => mediaItemId),
      );
      await this.queue.addBulk(
        rows.map(({ mediaItemId, titles, ...show }) => ({
          name: IngestionJob.BACKFILL_EPISODE_ORIGINAL_TITLES_ITEM,
          data: {
            ...show,
            titles: withSourceTitle(sourceTitles.get(mediaItemId), titles),
          } satisfies BackfillEpisodeOriginalTitlesJobData,
          opts: {
            jobId: buildEpisodeOriginalTitlesBackfillJobId(show.showId, day),
            priority: BACKFILL_EPISODE_ORIGINAL_TITLES_JOB_PRIORITY,
          },
        })),
      );
      queued += rows.length;
      cursor = rows[rows.length - 1].showId;
    }

    this.logger.log({ message: 'Episode original titles backfill dispatched', copied, queued });
  }

  async processItem(job: BackfillEpisodeOriginalTitlesJobData): Promise<void> {
    const { showId, tmdbId } = job;
    const episodes = await this.repository.findEpisodesMissingOriginalTitle(showId);
    if (episodes.length > 0) {
      const tvMaze = await this.tvMazeEpisodes(job, hasTvMazeEpisodes(episodes));
      const english = await this.tmdbEpisodeSources.fetchEnglish(
        tmdbId,
        seasonsWithTmdbEpisodes(episodes),
      );
      const applied = await this.repository.fillOriginalTitles(
        originalTitleFills(episodes, tvMaze, english.episodes, job.originalLanguage),
      );

      if (english.failedSeasons.length > 0) {
        throw new ExternalApiException(
          ErrorCode.TMDB_API_ERROR,
          'TMDB seasons request failed during episode original titles backfill',
          { tmdbId, failedSeasons: english.failedSeasons },
        );
      }

      this.logger.debug({
        message: 'Episode original titles backfilled',
        showId,
        missing: episodes.length,
        applied,
      });
    }
    await this.repository.markChecked(showId, this.clock.now());
  }

  private async tvMazeEpisodes(
    { imdbId, titles, firstAirYear }: BackfillEpisodeOriginalTitlesJobData,
    hasUnpairedEpisodes: boolean,
  ): Promise<ScheduledEpisode[]> {
    if (imdbId) {
      const episodes = await this.episodeSchedule.getEpisodesByImdbId(imdbId);
      if (episodes.length > 0) return episodes;
    }
    if (!hasUnpairedEpisodes) return [];
    for (const name of titles) {
      const episodes = await this.episodeSchedule.getEpisodesByShowName(name);
      if (episodes.length > 0 && isTvMazeNameMatch(firstAirYear, episodes)) return episodes;
    }
    return [];
  }
}
