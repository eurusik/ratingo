import { addUtcDays, utcDateFromDayId } from '@/common/utils/date.util';

import {
  changesLookbackStart,
  episodeTextsChangedSince,
  isEpisodeTextsRefreshDue,
  seasonsChangedSince,
  tmdbChangesDate,
} from './episode-texts-refresh';

const at = (dayId: string, hour: number, minute = 0): Date =>
  addUtcDays(utcDateFromDayId(dayId), (hour + minute / 60) / 24);

describe('episode texts refresh', () => {
  const now = at('20261214', 1, 50);

  it('reads the TMDB change list from the UTC day six hours back, so one skipped run is covered', () => {
    expect(tmdbChangesDate(changesLookbackStart(now))).toBe('2026-12-13');
  });

  it('refreshes a show at most once per two hours', () => {
    expect(isEpisodeTextsRefreshDue(null, now)).toBe(true);
    expect(isEpisodeTextsRefreshDue(at('20261213', 23, 50), now)).toBe(true);
    expect(isEpisodeTextsRefreshDue(at('20261214', 0, 10), now)).toBe(false);
  });

  it('looks for changes since the last refresh, at most thirteen days back', () => {
    expect(episodeTextsChangedSince(null, now)).toEqual(at('20261213', 19, 50));
    expect(episodeTextsChangedSince(at('20261210', 8), now)).toEqual(at('20261210', 8));
    expect(episodeTextsChangedSince(at('20261101', 0), now)).toEqual(at('20261201', 1, 50));
  });

  it('keeps regular seasons changed after the cutoff, once each, in order', () => {
    expect(
      seasonsChangedSince(
        [
          { seasonNumber: 4, changedAt: at('20261213', 13) },
          { seasonNumber: 2, changedAt: at('20261213', 14) },
          { seasonNumber: 4, changedAt: at('20261213', 15) },
          { seasonNumber: 3, changedAt: at('20261213', 11) },
          { seasonNumber: 0, changedAt: at('20261213', 16) },
        ],
        at('20261213', 12),
      ),
    ).toEqual([2, 4]);
  });
});
