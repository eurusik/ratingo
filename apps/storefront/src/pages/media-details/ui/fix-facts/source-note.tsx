'use client';

import { Button } from '@heroui/react';
import { trimmedText } from '@/entities/fix';
import type { FixFormState, FixInput, FormCopy } from '@/features/fix-text';
import type { DetailFixField } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';

export interface FactInputProps {
  input: FixInput<DetailFixField>;
  form: FixFormState<DetailFixField>;
  copy: FormCopy<DetailFixField>;
}

export function differsFromSource({ value, sourceText }: FixInput<DetailFixField>): boolean {
  return trimmedText(value) !== trimmedText(sourceText);
}

interface SourceNoteProps extends FactInputProps {
  onRestore?: () => void;
}

export function SourceNote({ input, form, copy, onRestore }: SourceNoteProps) {
  const { source } = useTranslation().dict.fixFacts;
  if (!differsFromSource(input)) return null;
  const { field, sourceText } = input;
  const sourceValue = copy.valueOf(field, sourceText);
  const action = sourceValue ? source.restore : source.remove;

  return (
    <span className="-my-1 flex flex-wrap items-center gap-x-1 text-[13px] leading-snug text-muted">
      <span className="wrap-anywhere tabular-nums">
        {sourceValue ? interpolate(source.has, { value: sourceValue }) : source.empty}
      </span>
      <Button
        variant="ghost"
        size="sm"
        isDisabled={form.isPublishing}
        aria-label={`${action}: ${copy.labelOf(field)}`}
        onPress={() => {
          form.change(field, sourceText ?? '');
          onRestore?.();
        }}
        className="-my-1.5 min-h-tap px-2 text-[13px] font-semibold text-accent"
      >
        {action}
      </Button>
    </span>
  );
}
