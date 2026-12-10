import { MediaType } from '@/common/enums/media-type.enum';

import { CREDIT_GROUP } from '../constants/credit-group';
import { upcomingCandidate } from '../testing/person-library-fixtures.testing';

import { buildUpcomingTitles, nextUpcomingByPerson } from './person-upcoming.policy';

describe('buildUpcomingTitles', () => {
  it('lists dated titles by date first and undated titles last', () => {
    const titles = buildUpcomingTitles([
      upcomingCandidate({ titleTmdbId: 1, releaseDate: null }),
      upcomingCandidate({ titleTmdbId: 2, releaseDate: '2027-06-01' }),
      upcomingCandidate({ titleTmdbId: 3, releaseDate: '2027-02-01' }),
    ]);

    expect(titles.map((title) => title.titleTmdbId)).toEqual([3, 2, 1]);
  });

  it('orders titles on the same date by popularity then by key', () => {
    const titles = buildUpcomingTitles([
      upcomingCandidate({ titleTmdbId: 1, popularity: 1 }),
      upcomingCandidate({ titleTmdbId: 2, popularity: 5 }),
      upcomingCandidate({ titleTmdbId: 3, popularity: null }),
      upcomingCandidate({ titleTmdbId: 4, popularity: null }),
    ]);

    expect(titles.map((title) => title.titleTmdbId)).toEqual([2, 1, 3, 4]);
  });

  it('merges several followed people of one title and keeps movies and shows apart', () => {
    const titles = buildUpcomingTitles([
      upcomingCandidate({ personTmdbId: 11, personName: 'Zed', titleTmdbId: 1 }),
      upcomingCandidate({ personTmdbId: 10, personName: 'Ann', titleTmdbId: 1 }),
      upcomingCandidate({
        personTmdbId: 10,
        personName: 'Ann',
        titleTmdbId: 1,
        mediaType: MediaType.SHOW,
      }),
    ]);

    expect(titles).toHaveLength(2);
    const movie = titles.find((title) => title.mediaType === MediaType.MOVIE);
    expect(movie?.people.map((person) => person.name)).toEqual(['Ann', 'Zed']);
  });

  it('drops credits outside the roles a follow notifies about', () => {
    const titles = buildUpcomingTitles([
      upcomingCandidate({
        titleTmdbId: 1,
        notifyGroups: [CREDIT_GROUP.DIRECTING],
        creditGroups: [CREDIT_GROUP.ACTING],
      }),
      upcomingCandidate({
        titleTmdbId: 2,
        notifyGroups: [CREDIT_GROUP.DIRECTING],
        creditGroups: [CREDIT_GROUP.ACTING, CREDIT_GROUP.DIRECTING],
      }),
      upcomingCandidate({
        titleTmdbId: 3,
        notifyGroups: null,
        creditGroups: [CREDIT_GROUP.WRITING],
      }),
    ]);

    expect(titles.map((title) => title.titleTmdbId)).toEqual([2, 3]);
  });

  it('keeps a title when only one of its followed people matches the roles', () => {
    const titles = buildUpcomingTitles([
      upcomingCandidate({
        personTmdbId: 10,
        titleTmdbId: 1,
        notifyGroups: [CREDIT_GROUP.DIRECTING],
        creditGroups: [CREDIT_GROUP.ACTING],
      }),
      upcomingCandidate({ personTmdbId: 11, titleTmdbId: 1, notifyGroups: null }),
    ]);

    expect(titles).toHaveLength(1);
    expect(titles[0].people.map((person) => person.tmdbId)).toEqual([11]);
  });

  it('returns nothing for no candidates', () => {
    expect(buildUpcomingTitles([])).toEqual([]);
  });
});

describe('nextUpcomingByPerson', () => {
  it('picks the first upcoming title of each person and skips people without one', () => {
    const next = nextUpcomingByPerson(
      [
        upcomingCandidate({ personTmdbId: 10, titleTmdbId: 1, releaseDate: '2027-06-01' }),
        upcomingCandidate({ personTmdbId: 10, titleTmdbId: 2, releaseDate: '2027-02-01' }),
        upcomingCandidate({ personTmdbId: 11, titleTmdbId: 3, releaseDate: null }),
      ],
      [10, 11, 12],
    );

    expect(next.get(10)?.titleTmdbId).toBe(2);
    expect(next.get(11)?.releaseDate).toBeNull();
    expect(next.has(12)).toBe(false);
  });

  it('only shows credits in the roles the follow notifies about', () => {
    const next = nextUpcomingByPerson(
      [
        upcomingCandidate({
          personTmdbId: 10,
          titleTmdbId: 1,
          releaseDate: '2027-01-01',
          notifyGroups: [CREDIT_GROUP.DIRECTING],
          creditGroups: [CREDIT_GROUP.ACTING],
        }),
      ],
      [10],
    );

    expect(next.size).toBe(0);
  });
});
