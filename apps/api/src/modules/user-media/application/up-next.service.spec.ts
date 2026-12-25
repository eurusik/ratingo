import { MediaType } from '@/common/enums/media-type.enum';
import { type IClockPort } from '@/modules/shared/clock';

import { type UpNextCandidate } from '../domain/entities/up-next.entity';
import { type IUpNextReaderPort } from '../domain/ports/up-next-reader.port';

import { UpNextService } from './up-next.service';

const NOW = new Date('2026-12-11T12:00:00.000Z');
const DAY_MS = 24 * 60 * 60 * 1000;

function candidate(id: string, airDate: Date | null, lastWatchedAt: Date | null): UpNextCandidate {
  return {
    mediaSummary: { id, type: MediaType.SHOW, title: id, slug: id, poster: null },
    episode: { id: `${id}-episode`, season: 1, episode: 1, airDate, airedFrom: airDate },
    remainingAired: 2,
    nextAirDate: null,
    isSeasonFinale: false,
    lastWatchedAt,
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

  it('returns an empty list when the reader finds nothing', async () => {
    reader.listCandidates.mockResolvedValue([]);

    await expect(service.getUpNext('user-1', 10)).resolves.toEqual({ items: [], total: 0 });
  });
});
