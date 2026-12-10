import type { CreditGroup, PersonPage } from '@/shared/api';
import { DEFAULT_LOCALE, formatCount, getDictionary, interpolate } from '@/shared/i18n';
import { truncateAtWord } from '@/shared/lib';
import { lifespanOf } from './person-dates';

const MAX_KNOWN_FOR_TITLES = 3;
const SENTENCE_END = /[.!?…]$/;
const TITLE_SEPARATOR = ', ';

const dict = getDictionary(DEFAULT_LOCALE);
const summaryCopy = dict.seo.person.summary;

function asSentence(text: string): string {
  return SENTENCE_END.test(text) ? text : `${text}.`;
}

function knownForTitles(person: PersonPage, group: CreditGroup): string[] {
  return person.knownFor
    .filter((credit) => credit.creditGroups.includes(group))
    .map((credit) => credit.title.trim())
    .filter(Boolean)
    .slice(0, MAX_KNOWN_FOR_TITLES);
}

function roleText(group: CreditGroup, titles: readonly string[]): string {
  const label = dict.person.groups[group];
  if (titles.length === 0) return label;
  const quoted = titles.map((title) => interpolate(summaryCopy.quotedTitle, { title }));
  return interpolate(summaryCopy.roleWithTitles, {
    group: label,
    titles: quoted.join(TITLE_SEPARATOR),
  });
}

function creditsText(person: PersonPage, group: CreditGroup): string | undefined {
  const summary = person.groups.find((candidate) => candidate.group === group);
  if (!summary || summary.total === 0) return undefined;
  const credits = formatCount(summary.total, dict.person.credits, DEFAULT_LOCALE);
  const movies = formatCount(summary.movies, summaryCopy.movies, DEFAULT_LOCALE);
  const shows = formatCount(summary.shows, summaryCopy.shows, DEFAULT_LOCALE);
  if (summary.movies > 0 && summary.shows > 0) {
    return interpolate(summaryCopy.creditsSplit, { credits, movies, shows });
  }
  if (summary.movies > 0) return movies;
  if (summary.shows > 0) return shows;
  return credits;
}

function lifespanText(person: PersonPage): string | undefined {
  const lifespan = person.birthday ? lifespanOf(person.birthday, person.deathday) : undefined;
  return lifespan ? interpolate(summaryCopy.lifespan, { lifespan }) : undefined;
}

function joinSentences(parts: readonly (string | undefined)[]): string {
  return parts
    .filter((part): part is string => Boolean(part))
    .map(asSentence)
    .join(' ');
}

function fitsIn(text: string, maxLength: number): boolean {
  return Array.from(text).length <= maxLength;
}

function withMostTitlesThatFit(person: PersonPage, group: CreditGroup, maxLength: number): string {
  const titles = knownForTitles(person, group);
  const credits = creditsText(person, group);
  const withTitles = (count: number) =>
    joinSentences([person.name, roleText(group, titles.slice(0, count)), credits]);

  let shown = titles.length;
  while (shown > 0 && !fitsIn(withTitles(shown), maxLength)) shown -= 1;
  return withTitles(shown);
}

export function personSummary(person: PersonPage, maxLength: number): string | undefined {
  const group = person.defaultGroup;
  if (!group) return undefined;

  const summary = truncateAtWord(withMostTitlesThatFit(person, group, maxLength), maxLength);
  const withLifespan = joinSentences([summary, lifespanText(person)]);
  return fitsIn(withLifespan, maxLength) ? withLifespan : summary;
}
