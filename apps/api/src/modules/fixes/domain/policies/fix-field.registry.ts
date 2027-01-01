import { pickUkrainianEpisodeTitle, pickUkrainianText } from '@/modules/shared/episode-text';

import {
  FixEntityKind,
  FixField,
  FixReason,
  FixWarning,
  SourceChangeRule,
  type FixEntityKindType,
  type FactFixField,
  type FixFieldType,
  type FixReasonType,
  type FixWarningType,
  type PictureFixField,
  type StillFixField,
  type SourceChangeRuleType,
  type TextFixField,
  type TrailerFixField,
} from '../constants/fix.constants';
import { ImageKind, type ImageKindType } from '../constants/image.constants';
import { FixValueProblem, InvalidFixValueError } from '../errors/fix.errors';

import {
  checkAgeRating,
  checkDay,
  checkDayOrYear,
  checkMinutes,
  cleanMinutes,
  type FactCheck,
} from './fact-value.policy';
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
  clearable: boolean;
  onSourceChange: SourceChangeRuleType;
  reasons: readonly FixReasonType[];
  clean: (raw: string) => string;
  pickNoteworthy: (sourceValue: string) => string | null;
}

export interface TextFieldSpec extends FixFieldSpec {
  maxLength: number;
  allowsContacts: boolean;
  isInUkrainian: boolean;
}

export interface FactFieldSpec extends FixFieldSpec {
  check: FactCheck;
}

export interface PictureFieldSpec extends FixFieldSpec {
  imageKind: ImageKindType;
}

const TEXT = {
  onSourceChange: SourceChangeRule.KEEP_OURS,
  reasons: [
    FixReason.OFFICIAL_TRANSLATION,
    FixReason.INACCURATE,
    FixReason.SPOILER,
    FixReason.COPIED_OR_RUSSIAN,
    FixReason.OTHER,
  ],
} as const;

const TITLE = {
  ...TEXT,
  maxLength: 150,
  allowsContacts: true,
  isInUkrainian: true,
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
  ...TEXT,
  clearable: true,
  allowsContacts: false,
  isInUkrainian: true,
  clean: cleanParagraphs,
  pickNoteworthy: pickUkrainianText,
} as const;

const PICTURE = {
  entityKind: FixEntityKind.MEDIA,
  clearable: true,
  onSourceChange: SourceChangeRule.KEEP_OURS,
  reasons: [
    FixReason.WATERMARK_OR_FANMADE,
    FixReason.LOW_QUALITY,
    FixReason.WRONG_TITLE,
    FixReason.COPIED_OR_RUSSIAN,
    FixReason.OTHER,
  ],
  clean: (path: string) => path,
  pickNoteworthy: () => null,
} as const;

const FACT = {
  entityKind: FixEntityKind.MEDIA,
  clearable: true,
  onSourceChange: SourceChangeRule.KEEP_OURS,
  reasons: [FixReason.INACCURATE, FixReason.WRONG_TITLE, FixReason.OTHER],
  clean: (raw: string) => raw.trim(),
  pickNoteworthy: (sourceValue: string) => sourceValue,
} as const;

export const TEXT_FIELDS: Readonly<Record<TextFixField, TextFieldSpec>> = {
  [FixField.MEDIA_TITLE]: {
    ...TITLE,
    entityKind: FixEntityKind.MEDIA,
    clearable: false,
    pickNoteworthy: pickUkrainianText,
  },
  [FixField.MEDIA_ORIGINAL_TITLE]: NATIVE_TITLE,
  [FixField.MEDIA_ENGLISH_TITLE]: NATIVE_TITLE,
  [FixField.MEDIA_OVERVIEW]: { ...OVERVIEW, entityKind: FixEntityKind.MEDIA, maxLength: 600 },
  [FixField.MEDIA_TAGLINE]: {
    ...TITLE,
    entityKind: FixEntityKind.MEDIA,
    clearable: true,
    allowsContacts: false,
    pickNoteworthy: pickUkrainianText,
  },
  [FixField.EPISODE_TITLE]: {
    ...TITLE,
    entityKind: FixEntityKind.EPISODE,
    clearable: true,
    pickNoteworthy: pickUkrainianEpisodeTitle,
  },
  [FixField.EPISODE_OVERVIEW]: { ...OVERVIEW, entityKind: FixEntityKind.EPISODE, maxLength: 300 },
};

export const PICTURE_FIELDS: Readonly<Record<PictureFixField, PictureFieldSpec>> = {
  [FixField.MEDIA_POSTER]: { ...PICTURE, imageKind: ImageKind.POSTER },
  [FixField.MEDIA_BACKDROP]: { ...PICTURE, imageKind: ImageKind.BACKDROP },
  [FixField.MEDIA_MOBILE_BACKDROP]: { ...PICTURE, imageKind: ImageKind.BACKDROP },
};

export const FACT_FIELDS: Readonly<Record<FactFixField, FactFieldSpec>> = {
  [FixField.MEDIA_RELEASE_DATE]: { ...FACT, check: checkDayOrYear },
  [FixField.MEDIA_THEATRICAL_RELEASE_DATE]: { ...FACT, check: checkDay },
  [FixField.MEDIA_DIGITAL_RELEASE_DATE]: { ...FACT, check: checkDay },
  [FixField.MEDIA_RUNTIME]: { ...FACT, clean: cleanMinutes, check: checkMinutes },
  [FixField.MEDIA_AGE_RATING]: { ...FACT, check: checkAgeRating },
};

const TRAILERS: FixFieldSpec = {
  entityKind: FixEntityKind.MEDIA,
  clearable: true,
  onSourceChange: SourceChangeRule.KEEP_OURS,
  reasons: [
    FixReason.WRONG_TITLE,
    FixReason.NOT_OFFICIAL,
    FixReason.VIDEO_BROKEN,
    FixReason.COPIED_OR_RUSSIAN,
    FixReason.OTHER,
  ],
  clean: (trailer) => trailer,
  pickNoteworthy: () => null,
};

const STILLS: FixFieldSpec = {
  entityKind: FixEntityKind.MEDIA,
  clearable: true,
  onSourceChange: SourceChangeRule.KEEP_OURS,
  reasons: PICTURE.reasons,
  clean: (mark) => mark,
  pickNoteworthy: () => null,
};

export const FIX_FIELDS: Readonly<Record<FixFieldType, FixFieldSpec>> = {
  ...TEXT_FIELDS,
  ...PICTURE_FIELDS,
  ...FACT_FIELDS,
  [FixField.MEDIA_VIDEOS]: TRAILERS,
  [FixField.MEDIA_STILLS]: STILLS,
};

export function isTextField(field: FixFieldType): field is TextFixField {
  return field in TEXT_FIELDS;
}

export function isFactField(field: FixFieldType): field is FactFixField {
  return field in FACT_FIELDS;
}

export function isPictureField(field: FixFieldType): field is PictureFixField {
  return field in PICTURE_FIELDS;
}

export function toPictureField(kind: ImageKindType): PictureFixField {
  return kind === ImageKind.POSTER ? FixField.MEDIA_POSTER : FixField.MEDIA_BACKDROP;
}

export function isTrailerField(field: FixFieldType): field is TrailerFixField {
  return field === FixField.MEDIA_VIDEOS;
}

export function isStillField(field: FixFieldType): field is StillFixField {
  return field === FixField.MEDIA_STILLS;
}

export function maxFixLength(field: TextFixField, shown: string | null): number {
  return Math.max(TEXT_FIELDS[field].maxLength, countCharacters(shown ?? ''));
}

export function acceptFixValue(
  field: TextFixField,
  raw: string | null,
  shown: string | null = null,
): string | null {
  const spec = TEXT_FIELDS[field];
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

export function acceptFactValue(
  field: FactFixField,
  raw: string | null,
  today: string,
): string | null {
  if (raw === null) return null;
  const { clean, check } = FACT_FIELDS[field];
  const value = clean(raw);
  const problem = check(value, today);
  if (problem !== null) throw new InvalidFixValueError(field, problem);
  return value;
}

export function findFixWarnings(field: FixFieldType, value: string | null): FixWarningType[] {
  if (value === null || !isTextField(field) || !TEXT_FIELDS[field].isInUkrainian) return [];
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
