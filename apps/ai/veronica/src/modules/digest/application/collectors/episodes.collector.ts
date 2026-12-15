import { Inject, Injectable } from '@nestjs/common';

import type { EpisodeAlignmentStats } from '../../domain/entities/snapshot';
import type { SourceReading } from '../../domain/entities/source-reading';
import { unavailable } from '../../domain/entities/source-reading';
import {
  EPISODE_ALIGNMENT_STATS_PORT,
  type EpisodeAlignmentStatsPort,
} from '../../domain/ports/episode-alignment-stats.port';

import { guarded } from './collector-helpers';

@Injectable()
export class EpisodesCollector {
  constructor(
    @Inject(EPISODE_ALIGNMENT_STATS_PORT) private readonly stats: EpisodeAlignmentStatsPort,
  ) {}

  collect(nowMs: number): Promise<SourceReading<EpisodeAlignmentStats>> {
    return guarded(() =>
      this.stats
        .readEpisodeAlignment(nowMs)
        .catch(() => unavailable<EpisodeAlignmentStats>('джерело не відповіло')),
    );
  }
}
