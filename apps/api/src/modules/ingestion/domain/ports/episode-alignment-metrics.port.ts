export interface IEpisodeAlignmentMetrics {
  recordCoverage(coverage: number): void;
}

export const EPISODE_ALIGNMENT_METRICS_PORT = Symbol('EPISODE_ALIGNMENT_METRICS_PORT');
