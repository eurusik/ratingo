import { getDictionary } from '@/shared/i18n';
import { calendarEpisode, calendarMovie } from './calendar-episode.fixture';
import { dayCount, dayCountLabel } from './day-count';
import type { CalendarDay } from './week-layout';

const uk = getDictionary('uk');

function day(partial: Partial<CalendarDay>): CalendarDay {
  return { key: '2026-12-02', episodes: [], movies: [], moreMovies: 0, ...partial };
}

describe('dayCountLabel', () => {
  it('counts episodes for a show day', () => {
    const episodes = [calendarEpisode(), calendarEpisode()];
    expect(dayCountLabel(dayCount(day({ episodes }), 'show'), uk, 'uk')).toMatch(/^2\sсерії$/);
  });

  it('counts the movies left out of the list too', () => {
    const counted = dayCount(day({ movies: [calendarMovie()], moreMovies: 4 }), 'movie');
    expect(dayCountLabel(counted, uk, 'uk')).toMatch(/^5\sфільмів$/);
  });

  it('counts only season and series premieres in premieres mode', () => {
    const episodes = [
      calendarEpisode({ seasonNumber: 3, episodeNumber: 1 }),
      calendarEpisode({ showId: 'show-b', seasonNumber: 2, episodeNumber: 4 }),
    ];
    expect(dayCountLabel(dayCount(day({ episodes }), 'premiere'), uk, 'uk')).toMatch(
      /^1\sпрем’єра$/,
    );
  });
});
