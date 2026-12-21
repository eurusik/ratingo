import { ENGLISH_LANGUAGE_CODE } from '@/common/constants';
import { NON_LATIN_SCRIPT_LANGUAGES } from '@/common/constants/latin-script.constants';

import { hasNonLatinLetter } from './title-script';

const NON_LATIN_LANGUAGES: ReadonlySet<string> = new Set(NON_LATIN_SCRIPT_LANGUAGES);

export function sourceNameLanguage(name: string, showLanguage: string | null): string | null {
  const writtenInLatin =
    !!showLanguage &&
    NON_LATIN_LANGUAGES.has(showLanguage.trim().toLowerCase()) &&
    !hasNonLatinLetter(name);
  return writtenInLatin ? ENGLISH_LANGUAGE_CODE : showLanguage;
}
