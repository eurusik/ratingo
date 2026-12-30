import { pickUkrainianEpisodeTitle, pickUkrainianText } from '@/modules/shared/episode-text';

import {
  FixEntityKind,
  FixField,
  FixWarning,
  SourceChangeRule,
  type FixEntityKindType,
  type FixFieldType,
  type FixWarningType,
  type SourceChangeRuleType,
} from '../constants/fix.constants';
import { FixValueProblem, InvalidFixValueError } from '../errors/fix.errors';

import {
  cleanParagraphs,
  cleanSingleLine,
  countCharacters,
  hasContacts,
  hasRussianLetters,
  isBlank,
} from './fix-text.policy';

export interface FixFieldSpec {
  entityKind: FixEntityKindType;
  maxLength: number;
  clearable: boolean;
  allowsContacts: boolean;
  isInUkrainian: boolean;
  onSourceChange: SourceChangeRuleType;
  clean: (raw: string) => string;
  pickNoteworthy: (sourceValue: string) => string | null;
}

const TITLE = {
  maxLength: 150,
  allowsContacts: true,
  isInUkrainian: true,
  onSourceChange: SourceChangeRule.KEEP_OURS,
  clean: cleanSingleLine,
} as const;

const NATIVE_TITLE = {
  ...TITLE,
  entityKind: FixEntityKind.MEDIA,
  clearable: true,
  isInUkrainian: false,
  pickNoteworthy: () => null,
} as const;

const OVERVIEW = {
  clearable: true,
  allowsContacts: false,
  isInUkrainian: true,
  onSourceChange: SourceChangeRule.KEEP_OURS,
  clean: cleanParagraphs,
  pickNoteworthy: pickUkrainianText,
} as const;

export const FIX_FIELDS: Readonly<Record<FixFieldType, FixFieldSpec>> = {
  [FixField.MEDIA_TITLE]: {
    ...TITLE,
    entityKind: FixEntityKind.MEDIA,
    clearable: false,
    pickNoteworthy: pickUkrainianText,
  },
  [FixField.MEDIA_ORIGINAL_TITLE]: NATIVE_TITLE,
  [FixField.MEDIA_ENGLISH_TITLE]: NATIVE_TITLE,
  [FixField.MEDIA_OVERVIEW]: { ...OVERVIEW, entityKind: FixEntityKind.MEDIA, maxLength: 600 },
  [FixField.EPISODE_TITLE]: {
    ...TITLE,
    entityKind: FixEntityKind.EPISODE,
    clearable: true,
    pickNoteworthy: pickUkrainianEpisodeTitle,
  },
  [FixField.EPISODE_OVERVIEW]: { ...OVERVIEW, entityKind: FixEntityKind.EPISODE, maxLength: 300 },
};

export function maxFixLength(field: FixFieldType, shown: string | null): number {
  return Math.max(FIX_FIELDS[field].maxLength, countCharacters(shown ?? ''));
}

export function acceptFixValue(
  field: FixFieldType,
  raw: string | null,
  shown: string | null = null,
): string | null {
  const spec = FIX_FIELDS[field];
  if (raw === null) {
    if (!spec.clearable) throw new InvalidFixValueError(field, FixValueProblem.NOT_CLEARABLE);
    return null;
  }

  const value = spec.clean(raw);
  if (isBlank(value)) throw new InvalidFixValueError(field, FixValueProblem.EMPTY);
  if (countCharacters(value) > maxFixLength(field, shown)) {
    throw new InvalidFixValueError(field, FixValueProblem.TOO_LONG);
  }
  if (!spec.allowsContacts && hasContacts(value)) {
    throw new InvalidFixValueError(field, FixValueProblem.HAS_CONTACTS);
  }
  return value;
}

export function findFixWarnings(field: FixFieldType, value: string | null): FixWarningType[] {
  if (value === null || !FIX_FIELDS[field].isInUkrainian) return [];
  return hasRussianLetters(value) ? [FixWarning.RUSSIAN_LETTERS] : [];
}

export function isSameFixValue(field: FixFieldType, a: string | null, b: string | null): boolean {
  const { clean } = FIX_FIELDS[field];
  return clean(a ?? '') === clean(b ?? '');
}

export function isNoteworthySourceChange(
  field: FixFieldType,
  change: { previous: string | null; next: string | null; ours: string },
): boolean {
  if (change.next === null || FIX_FIELDS[field].pickNoteworthy(change.next) === null) return false;
  return (
    !isSameFixValue(field, change.next, change.previous) &&
    !isSameFixValue(field, change.next, change.ours)
  );
}
