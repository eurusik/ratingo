import { pickUkrainianText } from '@/modules/shared/episode-text';

import { FixField } from '../constants/fix.constants';
import { SITE_LANGUAGE } from '../constants/language.constants';
import { MAX_TRAILER_NAME_LENGTH } from '../constants/trailer.constants';
import type { TrailerText, TrailerValue } from '../entities/trailer.entity';
import {
  FixValueProblem,
  InvalidFixValueError,
  type FixValueProblemType,
} from '../errors/fix.errors';

import { cleanSingleLine, countCharacters, isBlank } from './fix-text.policy';
import { acceptLanguage } from './language-choice.policy';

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
  return {
    name: cleaned,
    language: acceptLanguage(FixField.MEDIA_VIDEOS, language, blockedLanguages),
  };
}

export function shortenVideoName(name: string): string {
  return [...cleanSingleLine(name)].slice(0, MAX_TRAILER_NAME_LENGTH).join('').trim();
}

export function suggestTrailerLanguage(name: string): string | null {
  return pickUkrainianText(name) === null ? null : SITE_LANGUAGE;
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
