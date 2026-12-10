import * as fc from 'fast-check';

import { type FullCastCredit, type FullCrewCredit } from '@/modules/shared/contracts';

import { STORED_CAST_LIMIT, STORED_CREW_LIMIT } from '../constants/stored-credits.constants';

import { limitStoredCredits } from './stored-credits-limit.utils';

const episodes = fc.option(fc.integer({ min: 0, max: 50 }), { nil: null });

const castCredit = (personTmdbId: number): fc.Arbitrary<FullCastCredit> =>
  fc.record({
    personTmdbId: fc.constant(personTmdbId),
    name: fc.constant(`Person ${personTmdbId}`),
    originalName: fc.constant(null),
    profilePath: fc.constant(null),
    characters: fc.constant([]),
    billingOrder: fc.option(fc.nat({ max: 2000 }), { nil: null }),
    episodeCount: episodes,
  });

const crewCredit = (personTmdbId: number): fc.Arbitrary<FullCrewCredit> =>
  fc.record({
    personTmdbId: fc.constant(personTmdbId),
    name: fc.constant(`Person ${personTmdbId}`),
    originalName: fc.constant(null),
    profilePath: fc.constant(null),
    department: fc.constantFrom('Writing', 'Directing', 'Crew'),
    job: fc.constantFrom('Creator', 'Writer', 'Director', 'Producer', 'Grip', 'Key Grip'),
    episodeCount: episodes,
  });

const listOf = <T>(credit: (id: number) => fc.Arbitrary<T>, maxLength: number): fc.Arbitrary<T[]> =>
  fc
    .integer({ min: 0, max: maxLength })
    .chain((length) => fc.tuple(...Array.from({ length }, (_, index) => credit(index + 1))));

const isSubsequence = <T>(kept: readonly T[], all: readonly T[]): boolean => {
  let next = 0;
  for (const item of all) {
    if (item === kept[next]) next++;
  }
  return next === kept.length;
};

const episodesOf = (credit: { episodeCount: number | null }): number => credit.episodeCount ?? 0;

describe('limitStoredCredits', () => {
  it('keeps at most the limit, in TMDB order, and nothing when within it', () => {
    fc.assert(
      fc.property(
        listOf(castCredit, STORED_CAST_LIMIT + 60),
        listOf(crewCredit, STORED_CREW_LIMIT + 60),
        (cast, crew) => {
          const limited = limitStoredCredits({ cast, crew });
          expect(limited.cast).toHaveLength(Math.min(cast.length, STORED_CAST_LIMIT));
          expect(limited.crew).toHaveLength(Math.min(crew.length, STORED_CREW_LIMIT));
          expect(isSubsequence(limited.cast!, cast)).toBe(true);
          expect(isSubsequence(limited.crew!, crew)).toBe(true);
        },
      ),
      { numRuns: 40 },
    );
  });

  it('drops no cast member who has more episodes than one it keeps', () => {
    fc.assert(
      fc.property(listOf(castCredit, STORED_CAST_LIMIT + 60), (cast) => {
        const kept = new Set(limitStoredCredits({ cast, crew: null }).cast);
        const fewestKept = Math.min(...[...kept].map(episodesOf));
        const dropped = cast.filter((credit) => !kept.has(credit));
        expect(dropped.every((credit) => episodesOf(credit) <= fewestKept)).toBe(true);
      }),
      { numRuns: 40 },
    );
  });

  it('drops a key job only once every other job is gone, creators last of all', () => {
    const rankOf = (job: string): number =>
      ['Creator', 'Director', 'Writer', 'Producer'].includes(job)
        ? ['Creator', 'Director', 'Writer', 'Producer'].indexOf(job)
        : 4;
    fc.assert(
      fc.property(listOf(crewCredit, STORED_CREW_LIMIT + 60), (crew) => {
        const kept = new Set(limitStoredCredits({ cast: null, crew }).crew);
        const worstKept = Math.max(...[...kept].map((credit) => rankOf(credit.job)));
        const dropped = crew.filter((credit) => !kept.has(credit));
        expect(dropped.every((credit) => rankOf(credit.job) >= worstKept)).toBe(true);
      }),
      { numRuns: 40 },
    );
  });

  it('keeps the director of a movie whose crew TMDB lists past the limit', () => {
    const crew = Array.from({ length: STORED_CREW_LIMIT + 300 }, (_, index) => ({
      personTmdbId: index + 1,
      name: `Person ${index + 1}`,
      originalName: null,
      profilePath: null,
      department: 'Visual Effects',
      job: index === STORED_CREW_LIMIT + 250 ? 'Director' : 'Visual Effects Artist',
      episodeCount: null,
    }));

    const kept = limitStoredCredits({ cast: null, crew }).crew ?? [];

    expect(kept).toHaveLength(STORED_CREW_LIMIT);
    expect(kept.some((credit) => credit.job === 'Director')).toBe(true);
  });

  it('breaks an episode tie by billing order, the way a movie cast is cut', () => {
    const cast = Array.from({ length: STORED_CAST_LIMIT + 2 }, (_, index) => ({
      personTmdbId: index + 1,
      name: `Person ${index + 1}`,
      originalName: null,
      profilePath: null,
      characters: [],
      billingOrder: STORED_CAST_LIMIT + 1 - index,
      episodeCount: null,
    }));

    const kept = limitStoredCredits({ cast, crew: null }).cast ?? [];

    expect(kept.map((credit) => credit.personTmdbId)).toEqual(
      cast.slice(2).map((credit) => credit.personTmdbId),
    );
  });

  it('leaves a kind TMDB did not return as null', () => {
    expect(limitStoredCredits({ cast: null, crew: null })).toEqual({ cast: null, crew: null });
  });
});
