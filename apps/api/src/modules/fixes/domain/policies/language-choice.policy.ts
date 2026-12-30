import type { FixFieldType } from '../constants/fix.constants';
import { NO_LANGUAGE, OTHER_LANGUAGE } from '../constants/language.constants';
import { FixValueProblem, InvalidFixValueError } from '../errors/fix.errors';

const TWO_LETTER_LANGUAGE = /^[a-z]{2}$/;
const SPECIAL_LANGUAGES: readonly string[] = [NO_LANGUAGE, OTHER_LANGUAGE];

export function acceptLanguage(
  field: FixFieldType,
  language: string | undefined,
  blockedLanguages: readonly string[],
): string {
  if (language === undefined || !isLanguageCode(language)) {
    throw new InvalidFixValueError(field, FixValueProblem.LANGUAGE_REQUIRED);
  }
  if (blockedLanguages.includes(language)) {
    throw new InvalidFixValueError(field, FixValueProblem.LANGUAGE_BLOCKED);
  }
  return language;
}

function isLanguageCode(language: string): boolean {
  return TWO_LETTER_LANGUAGE.test(language) || SPECIAL_LANGUAGES.includes(language);
}
