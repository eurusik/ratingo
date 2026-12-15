import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { Queue } from 'bullmq';

import { formatUtcDayId } from '@/common/utils/date.util';
import { EPISODE_ALIGNMENT_VERSION } from '@/modules/ingestion/domain/constants/episode-alignment.constants';
import { alignEpisodes } from '@/modules/ingestion/domain/episode-alignment';
import {
  isAlignmentCurrent,
  oursFingerprint,
  tmdbSeasonFingerprints,
} from '@/modules/ingestion/domain/episode-alignment-fingerprint';
import { nextPairs } from '@/modules/ingestion/domain/episode-alignment-plan';
import {
  alignableTmdbEpisodes,
  alignmentCoverage,
  pairRecordsOf,
} from '@/modules/ingestion/domain/episode-pair-records';
import { buildEpisodeAlignmentJobId } from '@/modules/ingestion/domain/job-ids';
import {
  type AlignableEpisode,
  type EpisodePairRecord,
  type ShowEpisodeAlignment,
} from '@/modules/ingestion/domain/models/episode-alignment.model';
import { type EpisodesBySeason } from '@/modules/ingestion/domain/models/episode-sources.model';
import {
  EPISODE_ALIGNMENT_METRICS_PORT,
  type IEpisodeAlignmentMetrics,
} from '@/modules/ingestion/domain/ports/episode-alignment-metrics.port';
import {
  EPISODE_ALIGNMENT_REPOSITORY,
  type IEpisodeAlignmentRepository,
} from '@/modules/ingestion/domain/repositories/episode-alignment.repository.interface';
import {
  ALIGN_SHOW_EPISODES_JOB_PRIORITY,
  INGESTION_QUEUE,
  IngestionJob,
} from '@/modules/ingestion/ingestion.constants';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import { type AlignShowEpisodesJobData } from '@/modules/shared/contracts';

import { TmdbEpisodeSourcesService } from './tmdb-episode-sources.service';

export interface AlignmentRequest {
  showId: string | null;
  tmdbId: number;
  seasons: readonly number[];
  ours: readonly AlignableEpisode[];
  realign?: boolean;
}

export interface PendingAlignment {
  alignment: ShowEpisodeAlignment;
  records: EpisodePairRecord[];
}

export interface ResolvedAlignment {
  records: EpisodePairRecord[];
  localized: EpisodesBySeason;
  failedSeasons: number[];
  pending: PendingAlignment | null;
}

@Injectable()
export class EpisodeAlignmentService {
  private readonly logger = new Logger(EpisodeAlignmentService.name);

  constructor(
    private readonly tmdbSources: TmdbEpisodeSourcesService,
    @Inject(EPISODE_ALIGNMENT_REPOSITORY)
    private readonly repository: IEpisodeAlignmentRepository,
    @Inject(EPISODE_ALIGNMENT_METRICS_PORT)
    private readonly metrics: IEpisodeAlignmentMetrics,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
    @InjectQueue(INGESTION_QUEUE)
    private readonly queue: Queue,
  ) {}

  async resolve({
    showId,
    tmdbId,
    seasons,
    ours,
    realign = false,
  }: AlignmentRequest): Promise<ResolvedAlignment> {
    const stored = showId ? await this.repository.find(showId) : null;
    const localized = await this.tmdbSources.fetchLocalized(tmdbId, seasons);
    if (ours.length === 0) {
      return {
        records: [],
        localized: localized.episodes,
        failedSeasons: localized.failedSeasons,
        pending: null,
      };
    }
    const fingerprints = {
      oursFingerprint: oursFingerprint(ours),
      tmdbFingerprints: tmdbSeasonFingerprints(localized.episodes),
    };
    if (
      !realign &&
      stored &&
      isAlignmentCurrent(
        stored.alignment,
        fingerprints.oursFingerprint,
        fingerprints.tmdbFingerprints,
      )
    ) {
      return {
        records: stored.pairs,
        localized: localized.episodes,
        failedSeasons: localized.failedSeasons,
        pending: null,
      };
    }

    const english = await this.tmdbSources.fetchEnglish(tmdbId, [...localized.episodes.keys()]);
    const aligned = pairRecordsOf(
      alignEpisodes(ours, alignableTmdbEpisodes(localized.episodes, english.episodes)).pairs,
    );
    const next = nextPairs({ stored: stored?.pairs ?? null, aligned, realign });
    if (showId && next.changed.size > 0) await this.requestRealign(showId, tmdbId);

    const failedSeasons = [...localized.failedSeasons, ...english.failedSeasons];
    const coverage = alignmentCoverage(ours, next.records, this.clock.now().getTime());
    const complete = next.save && failedSeasons.length === 0;
    return {
      records: next.records,
      localized: localized.episodes,
      failedSeasons,
      pending: complete
        ? {
            alignment: { ...fingerprints, version: EPISODE_ALIGNMENT_VERSION, ...coverage },
            records: next.records,
          }
        : null,
    };
  }

  findShowId(tmdbId: number): Promise<string | null> {
    return this.repository.findShowId(tmdbId);
  }

  async saveForShow(tmdbId: number, pending: PendingAlignment): Promise<void> {
    const showId = await this.repository.findShowId(tmdbId);
    if (showId) await this.save(showId, pending);
  }

  async save(showId: string, { alignment, records }: PendingAlignment): Promise<void> {
    await this.repository.save(showId, alignment, records, this.clock.now());
    if (alignment.aired > 0) this.metrics.recordCoverage(alignment.paired / alignment.aired);
    this.logger.debug({
      message: 'Episode alignment saved',
      showId,
      aired: alignment.aired,
      paired: alignment.paired,
      pairs: records.length,
    });
  }

  private async requestRealign(showId: string, tmdbId: number): Promise<void> {
    await this.queue.add(
      IngestionJob.ALIGN_SHOW_EPISODES_ITEM,
      { showId, tmdbId } satisfies AlignShowEpisodesJobData,
      {
        jobId: buildEpisodeAlignmentJobId(showId, formatUtcDayId(this.clock.now())),
        priority: ALIGN_SHOW_EPISODES_JOB_PRIORITY,
      },
    );
    this.logger.log({ message: 'Episode realignment requested', showId, tmdbId });
  }
}
