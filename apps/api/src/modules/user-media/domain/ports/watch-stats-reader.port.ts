import { type WatchHistory } from '../entities/watch-stats.entity';
import { type UserMediaSummary } from '../repositories/user-media-state.repository.interface';

export const WATCH_STATS_READER_PORT = Symbol('WATCH_STATS_READER_PORT');

export interface IWatchStatsReaderPort {
  readHistory(userId: string, timeZone: string): Promise<WatchHistory>;
  findTitles(mediaItemIds: readonly string[]): Promise<Map<string, UserMediaSummary>>;
}
