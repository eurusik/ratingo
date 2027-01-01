import type { DetailFixField, FixContext, FixableText, TextFixField } from '@/shared/api';

export type WrittenField = TextFixField | DetailFixField;

export interface FixableValue<Field extends WrittenField = WrittenField> extends Omit<
  FixableText,
  'field' | 'maxLength'
> {
  field: Field;
  maxLength?: number;
}

export function fixableValueIn<Field extends WrittenField>(
  context: FixContext | undefined,
  field: Field,
): FixableValue<Field> | undefined {
  const text = context?.texts.find((candidate) => candidate.field === field);
  if (text) return { ...text, field };
  const fact = context?.facts.find((candidate) => candidate.field === field);
  if (!fact) return undefined;
  const { value, sourceValue, isOurs, changedBy } = fact;
  return { field, text: value, sourceText: sourceValue, isOurs, changedBy, canClear: isOurs };
}
