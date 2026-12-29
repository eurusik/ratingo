import type { Season } from '@/entities/episode';
import { episodeNeighbours, isEarlierEpisode, latestVersionOf } from './episode-neighbours';

const SEASONS: Season[] = [
  {
    number: 1,
    episodes: [
      { seasonNumber: 1, number: 1 },
      { seasonNumber: 1, number: 2 },
    ],
  },
  { number: 2, episodes: [{ seasonNumber: 2, number: 1 }] },
];

describe('isEarlierEpisode', () => {
  it('orders by season first, then by episode number', () => {
    expect(isEarlierEpisode({ seasonNumber: 1, number: 9 }, { seasonNumber: 2, number: 1 })).toBe(
      true,
    );
    expect(isEarlierEpisode({ seasonNumber: 2, number: 1 }, { seasonNumber: 1, number: 9 })).toBe(
      false,
    );
    expect(isEarlierEpisode({ seasonNumber: 1, number: 2 }, { seasonNumber: 1, number: 3 })).toBe(
      true,
    );
    expect(isEarlierEpisode({ seasonNumber: 1, number: 3 }, { seasonNumber: 1, number: 3 })).toBe(
      false,
    );
  });
});

describe('episodeNeighbours', () => {
  it('steps across the season boundary in both directions', () => {
    expect(episodeNeighbours(SEASONS, { seasonNumber: 1, number: 2 })).toEqual({
      previous: { seasonNumber: 1, number: 1 },
      next: { seasonNumber: 2, number: 1 },
    });
  });

  it('has no previous episode at the start and no next one at the end', () => {
    expect(episodeNeighbours(SEASONS, { seasonNumber: 1, number: 1 }).previous).toBeUndefined();
    expect(episodeNeighbours(SEASONS, { seasonNumber: 2, number: 1 }).next).toBeUndefined();
  });

  it('has no neighbours for an episode that is not in the list', () => {
    expect(episodeNeighbours(SEASONS, { seasonNumber: 9, number: 9 })).toEqual({});
  });
});

describe('latestVersionOf', () => {
  it('takes the fixed title of an episode that was opened before the fix', () => {
    const opened = { seasonNumber: 1, number: 2, title: 'Стара назва' };
    const fixed = { ...opened, title: 'Нова назва' };

    expect(latestVersionOf([{ number: 1, episodes: [fixed] }], opened)).toBe(fixed);
  });

  it('keeps the opened episode when the list no longer has it', () => {
    const opened = { seasonNumber: 9, number: 9 };

    expect(latestVersionOf(SEASONS, opened)).toBe(opened);
  });
});
