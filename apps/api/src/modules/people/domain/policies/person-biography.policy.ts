import {
  BIOGRAPHY_LANGUAGE,
  BIOGRAPHY_SOURCE,
  WIKIDATA_ID_PATTERN,
  WIKIPEDIA_BIOGRAPHY_OUTCOME,
  WIKIPEDIA_MIN_TIME_LEFT_MS,
} from '../constants/biography.constants';
import { PERSON_INTERACTIVE_SYNC_BUDGET_MS } from '../constants/person-sync.constants';
import { type PersonBiography } from '../entities/person-biography';

export type TmdbBiography = Pick<PersonBiography, 'biography' | 'biographyLanguage'>;

export type WikipediaBiographyOutcome =
  | { kind: typeof WIKIPEDIA_BIOGRAPHY_OUTCOME.FOUND; intro: string; articleUrl: string }
  | { kind: typeof WIKIPEDIA_BIOGRAPHY_OUTCOME.ABSENT }
  | { kind: typeof WIKIPEDIA_BIOGRAPHY_OUTCOME.UNKNOWN };

export interface BiographyChoice {
  tmdb: TmdbBiography;
  wikipedia: WikipediaBiographyOutcome;
  stored: PersonBiography | null;
}

const NO_BIOGRAPHY: PersonBiography = {
  biography: null,
  biographyLanguage: null,
  biographySource: null,
  biographySourceUrl: null,
};

export function isUkrainianBiography(biography: TmdbBiography): boolean {
  return (
    biography.biography !== null && biography.biographyLanguage === BIOGRAPHY_LANGUAGE.UKRAINIAN
  );
}

export function wikidataIdOf(
  externalIds: Readonly<Partial<Record<string, string>>>,
): string | null {
  const id = externalIds.wikidata;
  return id !== undefined && WIKIDATA_ID_PATTERN.test(id) ? id : null;
}

export function needsWikipediaBiography(person: TmdbBiography & { isAdult: boolean }): boolean {
  return !person.isAdult && !isUkrainianBiography(person);
}

export function interactiveSyncDeadlineMs(startedAtMs: number): number {
  return startedAtMs + PERSON_INTERACTIVE_SYNC_BUDGET_MS;
}

export function hasTimeForWikipedia(deadlineMs: number, nowMs: number): boolean {
  return deadlineMs - nowMs >= WIKIPEDIA_MIN_TIME_LEFT_MS;
}

export function choosePersonBiography({
  tmdb,
  wikipedia,
  stored,
}: BiographyChoice): PersonBiography {
  if (isUkrainianBiography(tmdb)) {
    return fromTmdb(tmdb);
  }
  if (wikipedia.kind === WIKIPEDIA_BIOGRAPHY_OUTCOME.FOUND) {
    return {
      biography: wikipedia.intro,
      biographyLanguage: BIOGRAPHY_LANGUAGE.UKRAINIAN,
      biographySource: BIOGRAPHY_SOURCE.WIKIPEDIA,
      biographySourceUrl: wikipedia.articleUrl,
    };
  }
  if (
    wikipedia.kind === WIKIPEDIA_BIOGRAPHY_OUTCOME.UNKNOWN &&
    stored !== null &&
    isUkrainianBiography(stored)
  ) {
    return stored;
  }
  return tmdb.biography === null ? NO_BIOGRAPHY : fromTmdb(tmdb);
}

function fromTmdb(tmdb: TmdbBiography): PersonBiography {
  return {
    biography: tmdb.biography,
    biographyLanguage: tmdb.biographyLanguage,
    biographySource: BIOGRAPHY_SOURCE.TMDB,
    biographySourceUrl: null,
  };
}
