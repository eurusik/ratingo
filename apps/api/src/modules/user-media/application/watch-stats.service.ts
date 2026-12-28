import { Inject, Injectable } from '@nestjs/common';

import { ValidationException } from '@/common/exceptions';
import { calendarDayIn } from '@/common/utils/date.util';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

import { WATCH_STATS_ERRORS } from '../domain/constants/watch-stats.constants';
import { type WatchStatsView, type WithMedia } from '../domain/entities/watch-stats.entity';
import { isPeriodKey } from '../domain/policies/watch-period.policy';
import { buildWatchStats, type WatchPeriodRequest } from '../domain/policies/watch-stats.policy';
import {
  type IWatchStatsReaderPort,
  WATCH_STATS_READER_PORT,
} from '../domain/ports/watch-stats-reader.port';
import { type UserMediaSummary } from '../domain/repositories/user-media-state.repository.interface';

@Injectable()
export class WatchStatsService {
  constructor(
    @Inject(WATCH_STATS_READER_PORT)
    private readonly reader: IWatchStatsReaderPort,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async getStats(
    userId: string,
    request: WatchPeriodRequest,
    timeZone: string,
  ): Promise<WatchStatsView> {
    if (request.at !== undefined && !isPeriodKey(request.mode, request.at)) {
      throw new ValidationException(WATCH_STATS_ERRORS.PERIOD_KEY);
    }
    const history = await this.reader.readHistory(userId, timeZone);
    const today = calendarDayIn(timeZone, this.clock.now());
    const stats = buildWatchStats(history, request, today);
    const titles = await this.reader.findTitles([
      ...new Set([...stats.titles, ...stats.mostRewatched].map(({ mediaItemId }) => mediaItemId)),
    ]);
    return {
      ...stats,
      titles: stats.titles.flatMap(withMedia(titles)),
      mostRewatched: stats.mostRewatched.flatMap(withMedia(titles)),
    };
  }
}

function withMedia(titles: ReadonlyMap<string, UserMediaSummary>) {
  return <T extends { mediaItemId: string }>({ mediaItemId, ...item }: T): WithMedia<T>[] => {
    const media = titles.get(mediaItemId);
    return media ? [{ ...item, media }] : [];
  };
}
