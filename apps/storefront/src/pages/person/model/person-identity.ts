import type { CreditGroup, PersonPage } from '@/shared/api';
import { ageOn, lifespanOf } from './person-dates';

const UKRAINIAN = 'uk';

export type PersonLife =
  | { kind: 'living'; age?: number; birthday?: string }
  | { kind: 'deceased'; lifespan: string };

export interface PersonIdentity {
  group: CreditGroup | null;
  life: PersonLife;
}

export interface PersonBio {
  text: string;
  foreignLanguage?: string;
}

export function personIdentity(person: PersonPage, today: string): PersonIdentity {
  const lifespan = lifespanOf(person.birthday, person.deathday);
  return {
    group: person.defaultGroup,
    life: lifespan
      ? { kind: 'deceased', lifespan }
      : {
          kind: 'living',
          age: ageOn(person.birthday, today),
          birthday: person.birthday ?? undefined,
        },
  };
}

export function isDeceased(person: PersonPage): boolean {
  return lifespanOf(person.birthday, person.deathday) !== undefined;
}

export function personBio(person: PersonPage): PersonBio | undefined {
  const text = person.biography?.trim();
  if (!text) return undefined;
  const language = person.biographyLanguage ?? UKRAINIAN;
  return { text, foreignLanguage: language === UKRAINIAN ? undefined : language };
}
