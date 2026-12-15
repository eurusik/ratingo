import type { EpisodeAlignmentStats } from '../entities/snapshot';
import type { SourceReading } from '../entities/source-reading';

export interface EpisodeAlignmentStatsPort {
  readEpisodeAlignment(windowEndMs: number): Promise<SourceReading<EpisodeAlignmentStats>>;
}

export const EPISODE_ALIGNMENT_STATS_PORT = Symbol('EPISODE_ALIGNMENT_STATS_PORT');
