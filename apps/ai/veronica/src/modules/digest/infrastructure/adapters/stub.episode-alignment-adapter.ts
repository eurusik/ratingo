import type { EpisodeAlignmentStats } from '../../domain/entities/snapshot';
import type { SourceReading } from '../../domain/entities/source-reading';
import { unavailable } from '../../domain/entities/source-reading';
import type { EpisodeAlignmentStatsPort } from '../../domain/ports/episode-alignment-stats.port';

const NOT_CONNECTED = 'звіт про вирівнювання серій ще не підключений';

export class StubEpisodeAlignmentAdapter implements EpisodeAlignmentStatsPort {
  async readEpisodeAlignment(): Promise<SourceReading<EpisodeAlignmentStats>> {
    return unavailable(NOT_CONNECTED);
  }
}
