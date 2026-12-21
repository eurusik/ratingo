import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { Queue } from 'bullmq';

import { formatUtcDayId } from '@/common/utils/date.util';
import { errorMessage } from '@/common/utils/error.utils';
import {
  alignableStoredEpisodes,
  alignableTmdbEpisodes,
  storedSeasonNumbers,
} from '@/modules/ingestion/domain/alignable-episodes';
import { alignEpisodes } from '@/modules/ingestion/domain/episode-alignment';
import {
  isAlignmentCurrent,
  isTmdbAlignmentCurrent,
  isUnalignedMarker,
  oursFingerprint,
  tmdbSeasonFingerprints,
  UNALIGNED_FINGERPRINT,
} from '@/modules/ingestion/domain/episode-alignment-fingerprint';
import {
  type AlignmentFingerprints,
  nextPairs,
  showEpisodeAlignment,
} from '@/modules/ingestion/domain/episode-alignment-plan';
import {
  alignmentCoverage,
  coverageRatio,
  pairRecordsOf,
} from '@/modules/ingestion/domain/episode-pair-records';
import { twinsForStoredEpisodes } from '@/modules/ingestion/domain/episode-twins';
import {
  type AlignableEpisode,
  type EpisodePairRecord,
  type ShowEpisodeAlignment,
  type StoredShowAlignment,
} from '@/modules/ingestion/domain/models/episode-alignment.model';
import { type StoredEpisode } from '@/modules/ingestion/domain/models/episode-details.model';
import {
  type EpisodesBySeason,
  type TmdbSeasonsFetch,
} from '@/modules/ingestion/domain/models/episode-sources.model';
import { type NormalizedEpisode } from '@/modules/ingestion/domain/models/normalized-media.model';
import {
  EPISODE_ALIGNMENT_METRICS_PORT,
  type IEpisodeAlignmentMetrics,
} from '@/modules/ingestion/domain/ports/episode-alignment-metrics.port';
import {
  EPISODE_ALIGNMENT_REPOSITORY,
  type IEpisodeAlignmentRepository,
} from '@/modules/ingestion/domain/repositories/episode-alignment.repository.interface';
import { INGESTION_QUEUE } from '@/modules/ingestion/ingestion.constants';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

import { alignShowEpisodesJob } from '../helpers/align-show-episodes-job';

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
  english: EpisodesBySeason;
  failedSeasons: number[];
  pending: PendingAlignment | null;
}

export interface StoredEpisodeTwins {
  twins: Map<string, NormalizedEpisode>;
  failedSeasons: number[];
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

  async align({
    showId,
    tmdbId,
    seasons,
    ours,
    realign = false,
  }: AlignmentRequest): Promise<ResolvedAlignment> {
    const stored = showId ? await this.repository.find(showId) : null;
    const localized = await this.tmdbSources.fetchLocalized(tmdbId, seasons);
    const fingerprints = this.fingerprintsOf(ours, localized.episodes);
    const reusable = !realign && this.isCurrent(stored, fingerprints);
    const fetchFailed = localized.failedSeasons.length > 0;
    const hasStoredPairs = (stored?.pairs.length ?? 0) > 0;
    if (ours.length === 0 || reusable || (fetchFailed && hasStoredPairs)) {
      return { ...this.storedResult(stored, localized), pending: null };
    }

    const english = await this.tmdbSources.fetchEnglish(tmdbId, [...localized.episodes.keys()]);
    const alignment = alignEpisodes(
      ours,
      alignableTmdbEpisodes(localized.episodes, english.episodes),
    );
    if (alignment.oversizedWindows > 0) {
      this.logger.log({
        message: 'Episode alignment left oversized windows unpaired',
        tmdbId,
        oversizedWindows: alignment.oversizedWindows,
      });
    }
    const aligned = pairRecordsOf(alignment.pairs);
    const next = nextPairs({ stored: stored?.pairs ?? null, aligned, realign });
    if (showId && next.changedEpisodes.size > 0) await this.requestAlignmentJob(showId, tmdbId);

    const coverage = alignmentCoverage(ours, next.records, this.clock.now().getTime());
    const failedSeasons = [...localized.failedSeasons, ...english.failedSeasons];
    const persistable = next.persistable && failedSeasons.length === 0;
    return {
      records: next.records,
      localized: localized.episodes,
      english: english.episodes,
      failedSeasons,
      pending: persistable
        ? { alignment: showEpisodeAlignment(fingerprints, coverage), records: next.records }
        : null,
    };
  }

  async twinsForStored(
    showId: string,
    tmdbId: number,
    stored: readonly StoredEpisode[],
  ): Promise<StoredEpisodeTwins> {
    const ours = alignableStoredEpisodes(stored);
    const alignment = ours.length > 0 ? await this.repository.find(showId) : null;
    const localized = await this.tmdbSources.fetchLocalized(tmdbId, storedSeasonNumbers(stored));
    const outdated =
      ours.length > 0 &&
      !isUnalignedMarker(alignment?.alignment ?? null) &&
      !isTmdbAlignmentCurrent(
        alignment?.alignment ?? null,
        tmdbSeasonFingerprints(localized.episodes),
      );
    if (outdated && localized.failedSeasons.length === 0) {
      await this.requestAlignmentJob(showId, tmdbId);
    }
    return {
      twins: twinsForStoredEpisodes(stored, alignment?.pairs ?? [], localized.episodes),
      failedSeasons: localized.failedSeasons,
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
    const stored = await this.repository.save(showId, alignment, records, this.clock.now());
    const ratio = coverageRatio(alignment);
    if (ratio !== null) this.metrics.recordCoverage(ratio);
    if (stored < records.length) {
      this.logger.warn({
        message: 'Episode pairs dropped without a stored episode',
        showId,
        pairs: records.length,
        stored,
      });
    }
  }

  async markUnaligned(showId: string): Promise<void> {
    if (await this.repository.find(showId)) return;
    await this.repository.save(
      showId,
      showEpisodeAlignment(
        { oursFingerprint: UNALIGNED_FINGERPRINT, tmdbFingerprints: {} },
        { aired: 0, paired: 0 },
      ),
      [],
      this.clock.now(),
    );
  }

  private fingerprintsOf(
    ours: readonly AlignableEpisode[],
    localized: EpisodesBySeason,
  ): AlignmentFingerprints {
    return {
      oursFingerprint: oursFingerprint(ours),
      tmdbFingerprints: tmdbSeasonFingerprints(localized),
    };
  }

  private isCurrent(
    stored: StoredShowAlignment | null,
    { oursFingerprint: ours, tmdbFingerprints: tmdb }: AlignmentFingerprints,
  ): boolean {
    return stored !== null && isAlignmentCurrent(stored.alignment, ours, tmdb);
  }

  private storedResult(
    stored: StoredShowAlignment | null,
    localized: TmdbSeasonsFetch,
  ): Omit<ResolvedAlignment, 'pending'> {
    return {
      records: stored?.pairs ?? [],
      localized: localized.episodes,
      english: new Map(),
      failedSeasons: localized.failedSeasons,
    };
  }

  private async requestAlignmentJob(showId: string, tmdbId: number): Promise<void> {
    const job = alignShowEpisodesJob(showId, tmdbId, formatUtcDayId(this.clock.now()));
    try {
      await this.queue.add(job.name, job.data, job.opts);
      this.logger.debug({ message: 'Episode alignment job requested', showId, tmdbId });
    } catch (err) {
      this.logger.warn({
        message: 'Episode alignment job request failed',
        showId,
        tmdbId,
        error: errorMessage(err),
      });
    }
  }
}
