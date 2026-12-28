import type { FixFieldType } from '../constants/fix.constants';

import { FIX_FIELDS, isNoteworthySourceChange } from './fix-field.registry';
import { isBlank } from './fix-text.policy';

export interface OurText {
  field: FixFieldType;
  value: string;
  sourceValue: string | null;
}

export interface TakenOffText {
  text: string | null;
  sourceValue: string | null;
  isDrifted: boolean;
}

export interface SourceReport {
  sourceValue: string | null;
  isNoteworthy: boolean;
  isChanged: boolean;
}

export function takeOffOurText(ours: OurText, stored: string | null): TakenOffText {
  const { field, value, sourceValue } = ours;
  if (stored !== value) {
    return { text: stored, sourceValue: pickSourceText(stored) ?? sourceValue, isDrifted: true };
  }
  const emptyText = FIX_FIELDS[field].clearable ? null : value;
  return { text: sourceValue ?? emptyText, sourceValue, isDrifted: false };
}

export function readSourceText(ours: OurText, incoming: string | null): SourceReport {
  const text = pickSourceText(incoming);
  if (text === null || text === ours.sourceValue) {
    return { sourceValue: ours.sourceValue, isNoteworthy: false, isChanged: false };
  }
  const change = { previous: ours.sourceValue, next: text, ours: ours.value };
  return {
    sourceValue: text,
    isNoteworthy: isNoteworthySourceChange(ours.field, change),
    isChanged: true,
  };
}

export function isLeftoverText(
  text: string | null,
  { value, sourceValue }: { value: string | null; sourceValue: string | null },
): boolean {
  return text !== null && (text === value || text === sourceValue);
}

function pickSourceText(text: string | null): string | null {
  return text === null || isBlank(text) ? null : text;
}
