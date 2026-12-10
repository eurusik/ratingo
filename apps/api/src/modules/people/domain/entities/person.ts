import { type PersonBiography } from './person-biography';

export interface Person extends PersonBiography {
  id: string;
  tmdbId: number;
  imdbId: string | null;
  name: string;
  alsoKnownAs: string[];
  profilePath: string | null;
  knownForDepartment: string | null;
  birthday: string | null;
  deathday: string | null;
  placeOfBirth: string | null;
  gender: number | null;
  popularity: number | null;
  isAdult: boolean;
  externalIds: Record<string, string>;
  detailsSyncedAt: Date | null;
  creditsSyncedAt: Date | null;
  baselineAt: Date | null;
  tmdbGoneAt: Date | null;
  syncRetryAt: Date | null;
}

export function isPersonStub(person: Pick<Person, 'detailsSyncedAt'>): boolean {
  return person.detailsSyncedAt === null;
}

export interface PersonStub {
  tmdbId: number;
  name: string;
  profilePath: string | null;
}
