import { getDictionary } from '@/shared/i18n';
import type { MovieDetailsView, ShowDetailsView } from '../details-view';
import { changesBetween, summaryOf } from './page-changes';
import { toPageSnapshot } from './page-snapshot';

const base = {
  mediaItemId: 'bear',
  slug: 'the-bear',
  title: 'Ведмідь',
  genres: ['Драма'],
  score: 7.8,
  externalRatings: [
    { source: 'imdb' as const, value: 8.4 },
    { source: 'trakt' as const, value: 82.1 },
  ],
  community: { raters: [], ratingCount: 0 },
  credits: { cast: [], directors: [], writers: [], creators: [] },
  castCount: 0,
  trailers: [{ key: 'old', title: 'Трейлер', language: 'uk' }],
  stills: { total: 0, items: [] },
  isReleaseYearOnly: false,
};

const episodes = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ seasonNumber: 1, number: index + 1 }));

const show: ShowDetailsView = {
  ...base,
  type: 'show',
  showId: 'bear-show',
  seasons: [{ number: 1, episodes: episodes(8) }],
};

const movie: MovieDetailsView = { ...base, type: 'movie' };

function summary(
  before: ShowDetailsView | MovieDetailsView,
  after: ShowDetailsView | MovieDetailsView,
  locale: 'uk' | 'en' = 'uk',
) {
  const changes = changesBetween(toPageSnapshot(before), toPageSnapshot(after));
  return changes && { text: summaryOf(changes, getDictionary(locale), locale) };
}

describe('what a refresh changed', () => {
  it('names new episodes, a trailer and ratings in both languages', () => {
    const after: ShowDetailsView = {
      ...show,
      seasons: [{ number: 1, episodes: episodes(18) }],
      trailers: [{ key: 'new', title: 'Новий', language: 'uk' }, ...show.trailers],
      externalRatings: [{ source: 'imdb', value: 8.5 }],
    };

    expect(summary(show, after)).toEqual({ text: '10 нових серій, трейлер і рейтинги' });
    expect(summary(show, after, 'en')).toEqual({ text: '10 new episodes, a trailer and ratings' });
  });

  it('says nothing is new when only votes, watchers and invisible fractions moved', () => {
    const after: ShowDetailsView = {
      ...show,
      watchingNow: 120,
      totalWatchers: 900,
      community: { raters: [], ratingCount: 3, averageScore: 9 },
      externalRatings: [
        { source: 'imdb', value: 8.41 },
        { source: 'trakt', value: 82.4 },
      ],
    };

    expect(summary(show, after)).toBeNull();
  });

  it('counts several trailers and does not count a removed one', () => {
    const trailer = (key: string) => ({ key, title: key, language: 'uk' });

    expect(summary(movie, { ...movie, trailers: [trailer('a'), trailer('b')] })).toEqual({
      text: '2 трейлери',
    });
    expect(summary(movie, { ...movie, trailers: [] })).toEqual({ text: undefined });
  });

  it('calls edits of known episodes episodes, without a number', () => {
    const [first, ...rest] = episodes(8);
    const seasons = [{ number: 1, episodes: [{ ...first!, title: 'Система' }, ...rest] }];
    const longer = [{ number: 1, episodes: [{ ...first!, runtimeMinutes: 55 }, ...rest] }];

    expect(summary(show, { ...show, seasons })).toEqual({ text: 'Серії' });
    expect(summary(show, { ...show, seasons: longer })).toEqual({ text: 'Серії' });
    expect(summary(show, { ...show, seasons: [{ number: 1, episodes: episodes(6) }] })).toEqual({
      text: 'Серії',
    });
  });

  it('names at most three changes and none for a detail without a word', () => {
    const after = {
      ...movie,
      externalRatings: [],
      releaseDate: '2027-01-01',
      title: 'Ведмедик',
      overview: 'Опис',
    };

    expect(summary(movie, after)).toEqual({ text: 'Рейтинги, дати і назва' });
    expect(summary(movie, { ...movie, runtimeMinutes: 90 })).toEqual({ text: undefined });
  });
});
