import { pickUkrainianText } from '@/modules/shared/episode-text';

import { FixField } from '../constants/fix.constants';
import { NO_LANGUAGE, OTHER_LANGUAGE, SITE_LANGUAGE } from '../constants/language.constants';
import { MAX_TRAILER_NAME_LENGTH } from '../constants/trailer.constants';
import type { TrailerText, TrailerValue } from '../entities/trailer.entity';
import {
  FixValueProblem,
  InvalidFixValueError,
  type FixValueProblemType,
} from '../errors/fix.errors';

import { cleanSingleLine, countCharacters, isBlank } from './fix-text.policy';

const TWO_LETTER_LANGUAGE = /^[a-z]{2}$/;
const SPECIAL_LANGUAGES: readonly string[] = [NO_LANGUAGE, OTHER_LANGUAGE];

export function encodeTrailer({ isAdded, isHidden, language, name }: TrailerValue): string {
  return JSON.stringify({ isAdded, isHidden, language, name });
}

export function decodeTrailer(encoded: string | null): TrailerValue | null {
  if (encoded === null) return null;
  const value: unknown = parseJson(encoded);
  return isTrailerValue(value) ? value : null;
}

export function acceptTrailerText(
  { name, language }: Partial<TrailerText>,
  blockedLanguages: readonly string[],
): TrailerText {
  const cleaned = cleanSingleLine(name ?? '');
  if (isBlank(cleaned)) throw refuse(FixValueProblem.EMPTY);
  if (countCharacters(cleaned) > MAX_TRAILER_NAME_LENGTH) throw refuse(FixValueProblem.TOO_LONG);
  if (language === undefined || !isLanguageCode(language)) {
    throw refuse(FixValueProblem.LANGUAGE_REQUIRED);
  }
  if (blockedLanguages.includes(language)) throw refuse(FixValueProblem.LANGUAGE_BLOCKED);
  return { name: cleaned, language };
}

export function shortenVideoName(name: string): string {
  return [...cleanSingleLine(name)].slice(0, MAX_TRAILER_NAME_LENGTH).join('').trim();
}

export function suggestTrailerLanguage(name: string): string | null {
  return pickUkrainianText(name) === null ? null : SITE_LANGUAGE;
}

function isLanguageCode(language: string): boolean {
  return TWO_LETTER_LANGUAGE.test(language) || SPECIAL_LANGUAGES.includes(language);
}

function refuse(problem: FixValueProblemType): InvalidFixValueError {
  return new InvalidFixValueError(FixField.MEDIA_VIDEOS, problem);
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function isTrailerValue(value: unknown): value is TrailerValue {
  if (typeof value !== 'object' || value === null) return false;
  const { isAdded, isHidden, name, language } = value as Partial<Record<string, unknown>>;
  return (
    typeof isAdded === 'boolean' &&
    typeof isHidden === 'boolean' &&
    typeof name === 'string' &&
    typeof language === 'string'
  );
}
