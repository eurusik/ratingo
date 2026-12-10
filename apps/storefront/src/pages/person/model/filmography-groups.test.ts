import { creditFixture } from './person-fixtures.testing';
import { filmographyGroups } from './filmography-groups';

const GROUPS = [
  { group: 'acting' as const, total: 1, movies: 1, shows: 0, upcoming: 1 },
  { group: 'directing' as const, total: 25, movies: 20, shows: 5, upcoming: 2 },
  { group: 'writing' as const, total: 10, movies: 10, shows: 0, upcoming: 1 },
];

describe('filmographyGroups', () => {
  it('subtracts the titles shown in «Скоро» from every role they belong to', () => {
    const hidden = [
      creditFixture({ tmdbId: 1, creditGroups: ['directing', 'writing'] }),
      creditFixture({ tmdbId: 2, mediaType: 'show', creditGroups: ['directing'] }),
    ];

    expect(filmographyGroups(GROUPS, 'directing', hidden)).toEqual([
      { group: 'directing', total: 23, movies: 19, shows: 4, upcoming: 2 },
      { group: 'writing', total: 9, movies: 9, shows: 0, upcoming: 1 },
      { group: 'acting', total: 1, movies: 1, shows: 0, upcoming: 1 },
    ]);
  });

  it('drops a role whose only titles are coming up and starts from the next one', () => {
    const hidden = [creditFixture({ tmdbId: 3, creditGroups: ['acting'] })];

    expect(filmographyGroups(GROUPS, 'acting', hidden).map((group) => group.group)).toEqual([
      'directing',
      'writing',
    ]);
  });
});
