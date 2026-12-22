import type { UpNextItem } from '@/shared/api';
import { pickLaunchIntroPosters } from './launch-intro-posters';
import { upNextItem } from './up-next-item.fixture';

const NOW = Date.parse('2026-12-22T12:00:00.000Z');
const POPULAR = Array.from({ length: 6 }, (_, index) => poster(`popular-${index}`, 'w342'));

function poster(name: string, width = 'w780') {
  return `https://image.tmdb.org/t/p/${width}/${name}.jpg`;
}

function show(id: string, dates: Partial<Pick<UpNextItem, 'lastWatchedAt' | 'nextAirDate'>> = {}) {
  const item = upNextItem({ id });
  const medium = poster(id, 'w500');
  return {
    ...item,
    ...dates,
    mediaSummary: {
      ...item.mediaSummary,
      poster: { thumb: medium, small: medium, medium, large: medium },
    },
  } as UpNextItem;
}

describe('pickLaunchIntroPosters', () => {
  it('opens with the show watched last and closes with the one airing soonest', () => {
    const shows = [
      show('later', { nextAirDate: '2026-12-30T20:00:00.000Z' }),
      show('soon', { nextAirDate: '2026-12-23T20:00:00.000Z' }),
      show('watching', { lastWatchedAt: '2026-12-21T20:00:00.000Z' }),
    ];

    const posters = pickLaunchIntroPosters(shows, POPULAR, NOW);

    expect(posters).toHaveLength(6);
    expect(posters[0]).toBe(poster('watching'));
    expect(posters.at(-1)).toBe(poster('soon'));
  });

  it('ignores air dates that have already passed', () => {
    const shows = [
      show('watching', { lastWatchedAt: '2026-12-21T20:00:00.000Z' }),
      show('aired', { nextAirDate: '2026-12-20T20:00:00.000Z' }),
    ];

    expect(pickLaunchIntroPosters(shows, POPULAR, NOW).at(-1)).toBe(poster('popular-3'));
  });

  it('shows popular titles to a guest', () => {
    expect(pickLaunchIntroPosters([], POPULAR, NOW)).toEqual(
      POPULAR.map((url) => url.replace('w342', 'w780')),
    );
  });

  it('never repeats a poster that is both tracked and popular', () => {
    const shows = [show('popular-0', { lastWatchedAt: '2026-12-21T20:00:00.000Z' })];

    const posters = pickLaunchIntroPosters(shows, POPULAR, NOW);

    expect(new Set(posters).size).toBe(posters.length);
  });

  it('skips shows without a poster', () => {
    expect(pickLaunchIntroPosters([upNextItem({ id: 'bare' })], [], NOW)).toEqual([]);
  });
});
