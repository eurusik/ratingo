import { Injectable } from '@nestjs/common';

import { type Histogram, metrics } from '@opentelemetry/api';

import { type IEpisodeAlignmentMetrics } from '@/modules/ingestion/domain/ports/episode-alignment-metrics.port';
import {
  EPISODE_ALIGNMENT_COVERAGE_BUCKETS,
  EPISODE_ALIGNMENT_COVERAGE_METRIC,
  METER_NAME,
} from '@/telemetry/telemetry.constants';

@Injectable()
export class OtelEpisodeAlignmentMetricsAdapter implements IEpisodeAlignmentMetrics {
  private readonly coverage: Histogram = metrics
    .getMeter(METER_NAME)
    .createHistogram(EPISODE_ALIGNMENT_COVERAGE_METRIC, {
      description:
        'Share of aired TVMaze episodes paired with a TMDB episode, one value per aligned show',
      advice: { explicitBucketBoundaries: EPISODE_ALIGNMENT_COVERAGE_BUCKETS },
    });

  recordCoverage(coverage: number): void {
    this.coverage.record(coverage);
  }
}
