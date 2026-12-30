import { NO_TEXT_LANGUAGE, OTHER_LANGUAGE, nameOfLanguage, type LanguageUse } from '@/entities/fix';
import type { TitleTrailers } from '@/shared/api';
import type { Dictionary, Locale } from '@/shared/i18n';
import { ENGLISH_LANGUAGE } from '@/shared/lib';

const FILM_LANGUAGES = [
  'ar az be bg bn ca cs da de el en es et eu fa fi fr ga gl he hi hr hu hy id is it ja',
  'ka kk ko lt lv mk ml ms nl no pl pt ro ru sk sl sq sr sv ta te th tl tr uk ur uz vi zh',
].flatMap((languages) => languages.split(' '));

export interface LanguageChoice {
  language: string;
  name: string;
}

export interface LanguageChoices {
  frequent: LanguageChoice[];
  all: LanguageChoice[];
}

type TitleLanguages = Pick<TitleTrailers, 'originalLanguage' | 'blockedLanguages'>;

export function languageChoices(
  { originalLanguage, blockedLanguages }: TitleLanguages,
  use: LanguageUse,
  dict: Dictionary,
  locale: Locale,
): LanguageChoices {
  const toChoice = (language: string): LanguageChoice => ({
    language,
    name: nameOfLanguage(language, use, dict, locale),
  });
  const isAllowed = (language: string | null): language is string =>
    language !== null && !blockedLanguages.includes(language);
  const frequent = new Set(
    [locale, originalLanguage, ENGLISH_LANGUAGE, NO_TEXT_LANGUAGE].filter(isAllowed),
  );
  const { compare } = new Intl.Collator(locale);
  const others = FILM_LANGUAGES.filter((language) => isAllowed(language) && !frequent.has(language))
    .map(toChoice)
    .sort((a, b) => compare(a.name, b.name));

  return { frequent: [...frequent].map(toChoice), all: [...others, toChoice(OTHER_LANGUAGE)] };
}

export function isLanguageFound(name: string, query: string): boolean {
  return name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
}

export function findLanguages({ frequent, all }: LanguageChoices, query: string): LanguageChoice[] {
  return [...frequent, ...all].filter(({ name }) => isLanguageFound(name, query));
}
