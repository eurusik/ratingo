import { type MediaType } from '@/common/enums/media-type.enum';

import { type ComparisonBasis, type WatchPeriodMode } from '../constants/watch-stats.constants';
import { type UserMediaSummary } from '../repositories/user-media-state.repository.interface';

export interface WatchMark {
  mediaItemId: string;
  type: MediaType;
  day: string;
  isDayOnly: boolean;
  isDateKnown: boolean;
  isRepeat: boolean;
  count: number;
  minutes: number;
  untimed: number;
}

export interface TitleRewatch {
  mediaItemId: string;
  day: string;
  isDateKnown: boolean;
}

export interface WatchHistory {
  marks: WatchMark[];
  rewatches: TitleRewatch[];
}

export interface WatchPeriod {
  mode: WatchPeriodMode;
  key: string | null;
  isCurrent: boolean;
  hasPrevious: boolean;
  hasNext: boolean;
  latestWatchedKey: string | null;
}

export interface WatchedAmount {
  count: number;
  minutes: number;
  repeats: number;
}

export interface WatchTotals {
  minutes: number;
  movies: WatchedAmount;
  episodes: WatchedAmount;
  untimed: number;
}

export interface WatchComparison {
  key: string;
  basis: ComparisonBasis;
  minutes: number;
}

export interface TitleWatchTime {
  mediaItemId: string;
  minutes: number;
  count: number;
  isRepeat: boolean;
}

export interface PeriodTitle extends TitleWatchTime {
  atOnceCount: number;
}

export interface WatchBucket {
  key: string;
  movies: number;
  episodes: number;
  minutes: number;
  titles: TitleWatchTime[];
}

export interface RewatchedTitle {
  mediaItemId: string;
  times: number;
}

export interface WatchStats {
  isEmptyHistory: boolean;
  period: WatchPeriod;
  totals: WatchTotals;
  comparison: WatchComparison | null;
  buckets: WatchBucket[];
  offChartMinutes: number;
  titles: PeriodTitle[];
  mostRewatched: RewatchedTitle[];
}

export type WithMedia<T> = Omit<T, 'mediaItemId'> & { media: UserMediaSummary };

export interface WatchStatsView extends Omit<WatchStats, 'titles' | 'mostRewatched'> {
  titles: WithMedia<PeriodTitle>[];
  mostRewatched: WithMedia<RewatchedTitle>[];
}
