import { type Person } from './person';
import { type PersonBiography } from './person-biography';
import { type PersonCredit } from './person-credit';

export interface PersonDocumentProfile extends PersonBiography {
  alsoKnownAs: string[];
  knownForDepartment: string | null;
  birthday: string | null;
  deathday: string | null;
  placeOfBirth: string | null;
}

export interface PersonDocument {
  profile: PersonDocumentProfile;
  credits: PersonCredit[];
}

export interface StoredPersonDocument {
  tmdbId: number;
  document: PersonDocument;
  fetchedAt: Date;
}

export interface PersonDocumentToSave {
  tmdbId: number;
  document: PersonDocument;
  fetchedAt: Date;
}

export interface PersonDocumentsSaved {
  saved: number;
  tooLarge: number[];
}

export interface PersonDocumentSource {
  person: Person;
  credits: PersonCredit[];
  creditsSyncedAt: Date;
}

export interface PersonDocBackfillResult {
  people: number;
  written: number;
  tooLarge: number;
}
