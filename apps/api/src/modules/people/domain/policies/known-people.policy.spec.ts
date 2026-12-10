import { MediaType } from '@/common/enums/media-type.enum';
import { utcDateFromDayId } from '@/common/utils/date.util';

import { type KnownTitleMatch } from '../entities/known-people';

import { pickKnownPeople } from './known-people.policy';

function match(overrides: Partial<KnownTitleMatch>): KnownTitleMatch {
  return {
    personTmdbId: 1,
    inCast: true,
    inCrew: false,
    mediaItemId: 'media-1',
    type: MediaType.MOVIE,
    slug: 'dune',
    title: 'Дюна',
    posterPath: '/dune.jpg',
    activityAt: utcDateFromDayId('20261101'),
    ...overrides,
  };
}

describe('pickKnownPeople', () => {
  it('returns nothing for no matches', () => {
    expect(pickKnownPeople([])).toEqual([]);
  });

  it('keeps the two most recent titles and drops the rest', () => {
    const people = pickKnownPeople([
      match({ mediaItemId: 'old', title: 'Old', activityAt: utcDateFromDayId('20250101') }),
      match({ mediaItemId: 'new', title: 'New', activityAt: utcDateFromDayId('20261201') }),
      match({ mediaItemId: 'mid', title: 'Mid', activityAt: utcDateFromDayId('20260601') }),
    ]);

    expect(people).toEqual([
      {
        personTmdbId: 1,
        inCast: true,
        inCrew: false,
        titles: [
          {
            mediaItemId: 'new',
            type: MediaType.MOVIE,
            slug: 'dune',
            title: 'New',
            posterPath: '/dune.jpg',
          },
          {
            mediaItemId: 'mid',
            type: MediaType.MOVIE,
            slug: 'dune',
            title: 'Mid',
            posterPath: '/dune.jpg',
          },
        ],
      },
    ]);
  });

  it('skips a title without a poster and takes the next one', () => {
    const [person] = pickKnownPeople([
      match({
        mediaItemId: 'no-poster',
        posterPath: null,
        activityAt: utcDateFromDayId('20261201'),
      }),
      match({ mediaItemId: 'with-poster' }),
    ]);

    expect(person.titles.map((title) => title.mediaItemId)).toEqual(['with-poster']);
  });

  it('leaves out a person whose titles all lack a poster', () => {
    expect(pickKnownPeople([match({ posterPath: null }), match({ posterPath: '' })])).toEqual([]);
  });

  it('counts a title matched through cast and crew once and marks both', () => {
    const [person] = pickKnownPeople([
      match({ inCast: true, inCrew: false }),
      match({ inCast: false, inCrew: true }),
    ]);

    expect(person).toMatchObject({ inCast: true, inCrew: true });
    expect(person.titles).toHaveLength(1);
  });

  it('orders people by TMDB id', () => {
    const people = pickKnownPeople([match({ personTmdbId: 9 }), match({ personTmdbId: 3 })]);

    expect(people.map((person) => person.personTmdbId)).toEqual([3, 9]);
  });
});
