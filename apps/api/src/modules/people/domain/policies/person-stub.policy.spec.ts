import * as fc from 'fast-check';

import { type CastMember, type Credits, type CrewMember } from '@/modules/shared/contracts';

import { type PersonStub } from '../entities/person';

import { personStubsOf } from './person-stub.policy';

const castMemberArb: fc.Arbitrary<CastMember> = fc.record({
  tmdbId: fc.integer({ min: -2, max: 30 }),
  name: fc.constantFrom('Bill Hader', ' Billy Ray ', '', '   ', 'Kristen Wiig'),
  character: fc.constantFrom('Barry', 'Self'),
  profilePath: fc.option(fc.constantFrom('/a.jpg', '/b.jpg', ''), { nil: null }),
  order: fc.nat({ max: 20 }),
});

const crewMemberArb: fc.Arbitrary<CrewMember> = fc.record({
  tmdbId: fc.integer({ min: -2, max: 30 }),
  name: fc.constantFrom('Alec Berg', 'Bill Hader', ''),
  job: fc.constantFrom('Director', 'Writer'),
  department: fc.constantFrom('Directing', 'Writing'),
  profilePath: fc.option(fc.constantFrom('/c.jpg', ''), { nil: null }),
});

const creditsArb: fc.Arbitrary<Credits> = fc.record({
  cast: fc.array(castMemberArb, { maxLength: 8 }),
  crew: fc.array(crewMemberArb, { maxLength: 8 }),
});

const fullCreditPeopleArb: fc.Arbitrary<PersonStub[]> = fc.array(
  fc.record({
    tmdbId: fc.integer({ min: -2, max: 40 }),
    name: fc.constantFrom('Henry Winkler', ' Sarah Goldberg ', '', 'Bill Hader'),
    profilePath: fc.option(fc.constantFrom('/d.jpg', ''), { nil: null }),
  }),
  { maxLength: 12 },
);

describe('personStubsOf - properties', () => {
  it('returns one stub per valid person, sorted by TMDB id', () => {
    fc.assert(
      fc.property(fc.array(creditsArb, { maxLength: 4 }), fullCreditPeopleArb, (titles, full) => {
        const ids = personStubsOf(titles, full).map((stub) => stub.tmdbId);
        expect(ids).toEqual([...new Set(ids)].sort((a, b) => a - b));
        expect(ids.every((id) => id > 0)).toBe(true);
      }),
    );
  });

  it('never keeps a blank name or an empty profile path', () => {
    fc.assert(
      fc.property(fc.array(creditsArb, { maxLength: 4 }), fullCreditPeopleArb, (titles, full) => {
        for (const stub of personStubsOf(titles, full)) {
          expect(stub.name).toBe(stub.name.trim());
          expect(stub.name).not.toBe('');
          expect(stub.profilePath).not.toBe('');
        }
      }),
    );
  });

  it('keeps a person known from any title or the full credits with a usable name', () => {
    fc.assert(
      fc.property(fc.array(creditsArb, { maxLength: 4 }), fullCreditPeopleArb, (titles, full) => {
        const expected = new Set(
          [...titles.flatMap((credits) => [...credits.cast, ...credits.crew]), ...full]
            .filter((member) => member.tmdbId > 0 && member.name.trim() !== '')
            .map((member) => member.tmdbId),
        );
        expect(new Set(personStubsOf(titles, full).map((stub) => stub.tmdbId))).toEqual(expected);
      }),
    );
  });
});

describe('personStubsOf - examples', () => {
  it('merges a person who both acts and directs, keeping the first known photo', () => {
    const credits: Credits = {
      cast: [{ tmdbId: 7, name: 'Bill Hader', character: 'Barry', profilePath: null, order: 0 }],
      crew: [
        {
          tmdbId: 7,
          name: 'Bill Hader',
          job: 'Director',
          department: 'Directing',
          profilePath: '/hader.jpg',
        },
      ],
    };
    expect(personStubsOf([credits], [])).toEqual([
      { tmdbId: 7, name: 'Bill Hader', profilePath: '/hader.jpg' },
    ]);
  });

  it('skips titles without credits and malformed stored entries', () => {
    const malformed = { cast: [null, { tmdbId: '9', name: 'X' }], crew: 'none' } as unknown;
    expect(personStubsOf([null, malformed as Credits], [])).toEqual([]);
  });

  it('adds people known only from the full cast and crew', () => {
    const credits: Credits = {
      cast: [{ tmdbId: 7, name: 'Bill Hader', character: 'Barry', profilePath: null, order: 0 }],
      crew: [],
    };
    const full: PersonStub[] = [
      { tmdbId: 7, name: 'Bill Hader', profilePath: '/hader.jpg' },
      { tmdbId: 12, name: 'Henry Winkler', profilePath: null },
    ];
    expect(personStubsOf([credits], full)).toEqual([
      { tmdbId: 7, name: 'Bill Hader', profilePath: '/hader.jpg' },
      { tmdbId: 12, name: 'Henry Winkler', profilePath: null },
    ]);
  });
});
