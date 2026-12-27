import { MediaType } from '@/common/enums/media-type.enum';
import { type IClockPort } from '@/modules/shared/clock';

import { type UpNextCandidate } from '../domain/entities/up-next.entity';
import { type IUpNextReaderPort } from '../domain/ports/up-next-reader.port';

import { UpNextService } from './up-next.service';

const NOW = new Date('2026-12-11T12:00:00.000Z');
const DAY_MS = 24 * 60 * 60 * 1000;

function candidate(
  id: string,
  airDate: Date | null,
  lastWatchedAt: Date | null,
  airedFrom: Date | null = airDate,
): UpNextCandidate {
  return {
    mediaSummary: { id, type: MediaType.SHOW, title: id, slug: id, poster: null },
    episode: { id: `${id}-episode`, season: 1, episode: 1, airDate, airedFrom },
    remainingAired: 2,
    nextAirDate: null,
    isSeasonFinale: false,
    lastWatchedAt,
    rewatch: null,
  };
}

describe('UpNextService', () => {
  const reader: jest.Mocked<IUpNextReaderPort> = { listCandidates: jest.fn() };
  const clock: IClockPort = { now: () => NOW };
  const service = new UpNextService(reader, clock);

  beforeEach(() => reader.listCandidates.mockReset());

  it('reads candidates at the clock time and returns the first page with the full total', async () => {
    reader.listCandidates.mockResolvedValue([
      candidate('b', new Date(NOW.getTime() - 30 * DAY_MS), new Date(NOW.getTime() - 5 * DAY_MS)),
      candidate('a', new Date(NOW.getTime() - 30 * DAY_MS), new Date(NOW.getTime() - 2 * DAY_MS)),
      candidate('unaired', new Date(NOW.getTime() + DAY_MS), null),
    ]);

    const result = await service.getUpNext('user-1', 1);

    expect(reader.listCandidates).toHaveBeenCalledWith('user-1', NOW);
    expect(result.total).toBe(2);
    expect(result.items.map((item) => item.mediaSummary.id)).toEqual(['a']);
  });

  it('offers a day-only episode before its placeholder hour and not as new after a watch that day', async () => {
    const placeholder = new Date('2026-12-11T17:00:00.000Z');
    const kyivMidnight = new Date('2026-12-10T22:00:00.000Z');
    const watchedThisMorning = new Date('2026-12-11T09:35:00.000Z');
    reader.listCandidates.mockResolvedValue([
      candidate('drop', placeholder, watchedThisMorning, kyivMidnight),
      candidate('weekly', placeholder, new Date(NOW.getTime() - 5 * DAY_MS), kyivMidnight),
    ]);

    const { items } = await service.getUpNext('user-1', 10);

    expect(items.map(({ mediaSummary, isNew }) => [mediaSummary.id, isNew])).toEqual([
      ['weekly', true],
      ['drop', false],
    ]);
  });

  it('returns an empty list when the reader finds nothing', async () => {
    reader.listCandidates.mockResolvedValue([]);

    await expect(service.getUpNext('user-1', 10)).resolves.toEqual({ items: [], total: 0 });
  });
});
