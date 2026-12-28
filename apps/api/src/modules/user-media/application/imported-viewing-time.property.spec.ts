import * as fc from 'fast-check';

import { importedViewingTime } from './imported-viewing-time';

const MIN_MS = -631_152_000_000;
const MAX_MS = 4_102_444_800_000;
const instant = fc.integer({ min: MIN_MS, max: MAX_MS });
const datedEpisode = fc.record({
  season: fc.integer({ min: 1, max: 20 }),
  episode: fc.integer({ min: 1, max: 50 }),
  watchedAt: instant.map((ms) => new Date(ms).toISOString()),
});

describe('importedViewingTime', () => {
  const now = new Date(MAX_MS);

  it('is the latest known watch time, never after now', () => {
    fc.assert(
      fc.property(fc.array(datedEpisode, { minLength: 1 }), instant, (episodes, nowMs) => {
        const latest = Math.max(...episodes.map(({ watchedAt }) => Date.parse(watchedAt)));
        expect(importedViewingTime(episodes, new Date(nowMs))?.getTime()).toBe(
          Math.min(latest, nowMs),
        );
      }),
    );
  });

  it('ignores undated, unreadable and special episodes', () => {
    fc.assert(
      fc.property(datedEpisode, instant, (episode, specialMs) => {
        const noise = [
          { season: 2, episode: 1 },
          { season: 2, episode: 2, watchedAt: 'yesterday' },
          { season: 0, episode: 1, watchedAt: new Date(specialMs).toISOString() },
        ];
        expect(importedViewingTime([...noise, episode], now)).toEqual(new Date(episode.watchedAt));
        expect(importedViewingTime(noise, now)).toBeNull();
      }),
    );
  });

  it.each([null, undefined, []])('is unknown without episodes: %p', (episodes) => {
    expect(importedViewingTime(episodes, now)).toBeNull();
  });
});
