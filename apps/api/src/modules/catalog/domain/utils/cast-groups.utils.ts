import {
  ANTHOLOGY_MAIN_CAST_SIZE,
  CHARACTER_SEPARATOR,
  MOVIE_MAIN_CAST_SIZE,
  RECURRING_MIN_EPISODES,
} from '../constants/credit-grouping.constants';
import {
  type CastEntry,
  type MovieCastGroups,
  type ShowCastGroups,
  type TitleCastCredit,
} from '../types/title-credits.types';

import { maxKnown, minKnown } from './known-number.utils';

interface CastPerson {
  tmdbId: number;
  name: string;
  originalName: string | null;
  profilePath: string | null;
  isStub: boolean;
  characters: string[];
  billingOrder: number | null;
  episodeCount: number | null;
  position: number;
}

export function groupMovieCast(cast: readonly TitleCastCredit[]): MovieCastGroups {
  const people = castPeopleOf(cast).map(toCastEntry);
  return {
    main: people.slice(0, MOVIE_MAIN_CAST_SIZE),
    other: people.slice(MOVIE_MAIN_CAST_SIZE),
  };
}

export function groupShowCast(
  cast: readonly TitleCastCredit[],
  totalEpisodes: number | null,
): ShowCastGroups {
  const people = castPeopleOf(cast);
  if (people.every((person) => person.episodeCount === null)) {
    return { main: people.map(toCastEntry), recurring: [], guest: [], mainByBilling: false };
  }
  const reference = referenceEpisodeCount(people, totalEpisodes);
  const inMostEpisodes = people.filter((person) => isInMostEpisodes(person, reference));
  const mainByBilling = inMostEpisodes.length === 0 && people.length > 0;
  const main = mainByBilling ? people.slice(0, ANTHOLOGY_MAIN_CAST_SIZE) : inMostEpisodes;
  const mainIds = new Set(main.map((person) => person.tmdbId));
  const rest = people.filter((person) => !mainIds.has(person.tmdbId)).sort(byEpisodesThenBilling);
  return {
    main: main.map(toCastEntry),
    recurring: rest.filter(isRecurring).map(toCastEntry),
    guest: rest.filter((person) => !isRecurring(person)).map(toCastEntry),
    mainByBilling,
  };
}

function castPeopleOf(cast: readonly TitleCastCredit[]): CastPerson[] {
  const byPerson = new Map<number, CastPerson>();
  for (const credit of cast) {
    const known = byPerson.get(credit.tmdbId);
    if (known === undefined) {
      byPerson.set(credit.tmdbId, {
        tmdbId: credit.tmdbId,
        name: credit.name,
        originalName: credit.originalName,
        profilePath: credit.profilePath,
        isStub: credit.isStub,
        characters: [...new Set(credit.characters)],
        billingOrder: credit.billingOrder,
        episodeCount: credit.episodeCount,
        position: credit.position,
      });
      continue;
    }
    byPerson.set(credit.tmdbId, mergeCastCredit(known, credit));
  }
  return [...byPerson.values()].sort(byBilling);
}

function mergeCastCredit(person: CastPerson, credit: TitleCastCredit): CastPerson {
  const earlier = credit.position < person.position;
  return {
    ...person,
    characters: earlier
      ? [...new Set([...credit.characters, ...person.characters])]
      : [...new Set([...person.characters, ...credit.characters])],
    billingOrder: minKnown(person.billingOrder, credit.billingOrder),
    episodeCount: maxKnown(person.episodeCount, credit.episodeCount),
    position: Math.min(person.position, credit.position),
  };
}

function referenceEpisodeCount(
  people: readonly CastPerson[],
  totalEpisodes: number | null,
): number {
  if (totalEpisodes !== null && totalEpisodes > 0) {
    return totalEpisodes;
  }
  return Math.max(0, ...people.map(episodesOf));
}

function isInMostEpisodes(person: CastPerson, referenceEpisodes: number): boolean {
  const episodes = episodesOf(person);
  return episodes > 0 && episodes * 2 >= referenceEpisodes;
}

function isRecurring(person: CastPerson): boolean {
  return episodesOf(person) >= RECURRING_MIN_EPISODES;
}

function episodesOf(person: CastPerson): number {
  return person.episodeCount ?? 0;
}

function byBilling(a: CastPerson, b: CastPerson): number {
  return billingRank(a) - billingRank(b) || a.position - b.position;
}

function byEpisodesThenBilling(a: CastPerson, b: CastPerson): number {
  return episodesOf(b) - episodesOf(a) || byBilling(a, b);
}

function billingRank(person: CastPerson): number {
  return person.billingOrder ?? Number.MAX_SAFE_INTEGER;
}

function toCastEntry(person: CastPerson): CastEntry {
  return {
    tmdbId: person.tmdbId,
    name: person.name,
    originalName: person.originalName,
    profilePath: person.profilePath,
    isStub: person.isStub,
    character: person.characters.length > 0 ? person.characters.join(CHARACTER_SEPARATOR) : null,
    episodeCount: person.episodeCount,
  };
}
