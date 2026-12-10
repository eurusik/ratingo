import * as fc from 'fast-check';

import { type TitleCastCredit, type TitleCrewCredit } from '../types/title-credits.types';

export function castCredit(overrides: Partial<TitleCastCredit> = {}): TitleCastCredit {
  return {
    tmdbId: 1,
    name: 'Актор',
    originalName: 'Actor',
    profilePath: null,
    isStub: false,
    position: 0,
    characters: [],
    billingOrder: 0,
    episodeCount: null,
    ...overrides,
  };
}

export function crewCredit(overrides: Partial<TitleCrewCredit> = {}): TitleCrewCredit {
  return {
    tmdbId: 1,
    name: 'Член команди',
    originalName: 'Crew Member',
    profilePath: null,
    isStub: false,
    position: 0,
    department: 'Directing',
    job: 'Director',
    episodeCount: null,
    ...overrides,
  };
}

const CHARACTERS = ['Walter White', 'Jesse', 'Himself', 'Narrator', ''];

export const castCreditsArb: fc.Arbitrary<TitleCastCredit[]> = fc
  .array(
    fc.record({
      tmdbId: fc.integer({ min: 1, max: 40 }),
      characters: fc.uniqueArray(fc.constantFrom(...CHARACTERS.filter(Boolean)), {
        maxLength: 2,
      }),
      billingOrder: fc.option(fc.integer({ min: 0, max: 60 }), { nil: null }),
      episodeCount: fc.option(fc.integer({ min: 0, max: 120 }), { nil: null }),
    }),
    { maxLength: 80 },
  )
  .map((rows) =>
    rows.map((row, position) => castCredit({ ...row, name: `Person ${row.tmdbId}`, position })),
  );

const JOBS: ReadonlyArray<[string, string | null]> = [
  ['Director', 'Directing'],
  ['Screenplay', 'Writing'],
  ['Writer', 'Writing'],
  ['Novel', 'Writing'],
  ['Story', 'Writing'],
  ['Teleplay', 'Writing'],
  ['Creator', 'Writing'],
  ['Original Music Composer', 'Sound'],
  ['Director of Photography', 'Camera'],
  ['Editor', 'Editing'],
  ['Production Design', 'Art'],
  ['Costume Design', 'Costume & Make-Up'],
  ['Casting', 'Production'],
  ['Producer', 'Production'],
  ['Executive Producer', 'Production'],
  ['Key Grip', 'Crew'],
  ['Makeup Artist', 'Costume & Make-Up'],
  ['Sound Mixer', 'Sound'],
  ['Stunts', null],
  ['VFX Supervisor', 'Visual Effects'],
];

export const crewCreditsArb: fc.Arbitrary<TitleCrewCredit[]> = fc
  .array(
    fc.record({
      tmdbId: fc.integer({ min: 1, max: 30 }),
      job: fc.constantFrom(...JOBS),
      episodeCount: fc.option(fc.integer({ min: 0, max: 120 }), { nil: null }),
    }),
    { maxLength: 120 },
  )
  .map((rows) =>
    rows.map(({ tmdbId, job: [job, department], episodeCount }, position) =>
      crewCredit({ tmdbId, name: `Person ${tmdbId}`, job, department, episodeCount, position }),
    ),
  );
