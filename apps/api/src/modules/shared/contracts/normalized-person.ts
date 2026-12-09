import { type MediaType } from '@/common/enums/media-type.enum';

export const PERSON_CREDIT_TYPE = {
  CAST: 'cast',
  CREW: 'crew',
} as const;

export type PersonCreditType = (typeof PERSON_CREDIT_TYPE)[keyof typeof PERSON_CREDIT_TYPE];

export interface NormalizedPersonCredit {
  mediaType: MediaType;
  titleTmdbId: number;
  creditType: PersonCreditType;
  department: string | null;
  job: string | null;
  character: string | null;
  episodeCount: number | null;
  order: number | null;
  title: string;
  originalTitle: string | null;
  posterPath: string | null;
  releaseDate: string | null;
  genreIds: number[];
  voteCount: number | null;
  voteAverage: number | null;
  popularity: number | null;
  isAdult: boolean;
}

export interface NormalizedPerson {
  tmdbId: number;
  imdbId: string | null;
  name: string;
  alsoKnownAs: string[];
  profilePath: string | null;
  knownForDepartment: string | null;
  biography: string | null;
  biographyLanguage: string | null;
  birthday: string | null;
  deathday: string | null;
  placeOfBirth: string | null;
  gender: number | null;
  popularity: number | null;
  isAdult: boolean;
  externalIds: Record<string, string>;
  credits: NormalizedPersonCredit[];
}

export const PERSON_FETCH_MODE = {
  INTERACTIVE: 'interactive',
  BACKGROUND: 'background',
} as const;

export type PersonFetchMode = (typeof PERSON_FETCH_MODE)[keyof typeof PERSON_FETCH_MODE];
