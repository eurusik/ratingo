import { MediaType } from '@/common/enums/media-type.enum';
import { ValidationException } from '@/common/exceptions';

import { markOf } from '../domain/policies/watch-stats.testing';
import { type IWatchStatsReaderPort } from '../domain/ports/watch-stats-reader.port';

import { WatchStatsService } from './watch-stats.service';

const KYIV = 'Europe/Kyiv';
const NEW_YEAR_IN_KYIV = new Date('2026-12-31T22:30:00.000Z');

const summaryOf = (id: string) => ({
  id,
  type: MediaType.SHOW,
  title: id,
  slug: id,
  poster: null,
});

describe('WatchStatsService', () => {
  let reader: jest.Mocked<IWatchStatsReaderPort>;
  let service: WatchStatsService;

  beforeEach(() => {
    reader = {
      readHistory: jest.fn().mockResolvedValue({ marks: [], rewatches: [] }),
      findTitles: jest.fn().mockResolvedValue(new Map()),
    };
    service = new WatchStatsService(reader, { now: () => NEW_YEAR_IN_KYIV });
  });

  it.each([
    ['Europe/Kyiv', '2027-01'],
    ['Europe/London', '2026-12'],
  ])('counts days by the clock of the viewer in %s', async (timeZone, month) => {
    const { period } = await service.getStats('user', { mode: 'month' }, timeZone);

    expect(reader.readHistory).toHaveBeenCalledWith('user', timeZone);
    expect(period.key).toBe(month);
  });

  it.each([
    { mode: 'month', at: '2026' },
    { mode: 'year', at: '2026-12' },
    { mode: 'all', at: '2026' },
  ] as const)('refuses a key of another kind: $mode $at', async (request) => {
    await expect(service.getStats('user', request, KYIV)).rejects.toBeInstanceOf(
      ValidationException,
    );
    expect(reader.readHistory).not.toHaveBeenCalled();
  });

  it('reads each listed title once and drops one that is gone', async () => {
    reader.readHistory.mockResolvedValue({
      marks: [markOf({ mediaItemId: 'kept' }), markOf({ mediaItemId: 'gone' })],
      rewatches: [{ mediaItemId: 'kept', day: '2026-12-10', isDateKnown: true }],
    });
    reader.findTitles.mockResolvedValue(new Map([['kept', summaryOf('kept')]]));

    const stats = await service.getStats('user', { mode: 'year', at: '2026' }, KYIV);

    expect(reader.findTitles).toHaveBeenCalledWith(['gone', 'kept']);
    expect(stats.titles).toEqual([
      { media: summaryOf('kept'), minutes: 50, count: 1, isRepeat: false, atOnceCount: 0 },
    ]);
    expect(stats.mostRewatched).toEqual([{ media: summaryOf('kept'), times: 1 }]);
    expect(stats.totals.minutes).toBe(100);
  });
});
