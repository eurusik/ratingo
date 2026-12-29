'use client';

import {
  Description,
  FieldError,
  Input,
  Label,
  Skeleton,
  TextArea,
  TextField,
} from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import type { FixField } from '@/shared/api';
import { interpolate, useTranslation, type Dictionary } from '@/shared/i18n';
import { textKindOf } from '../model/fix-target';
import type { FixFormState, FixInput } from '../model/use-fix-form';

const NEAR_LIMIT_SHARE = 0.8;

const TEXT_AREA =
  'min-h-36 w-full flex-1 resize-none rounded-[20px] px-4 py-3.5 text-base leading-normal wrap-anywhere sm:text-base md:min-h-40';

export function fieldLabel(field: FixField, dict: Dictionary): string {
  return field === 'episode.overview'
    ? dict.fixText.fields.episodeOverview
    : dict.fixText.fields[textKindOf(field)];
}

function LengthCounter({ length, max }: { length: number; max: number }) {
  const { dict } = useTranslation();
  if (length < max * NEAR_LIMIT_SHARE) return null;

  return (
    <Description className="self-end text-xs text-muted tabular-nums">
      {interpolate(dict.fixText.counter, { count: length, max })}
    </Description>
  );
}

function FixTextField({
  input,
  form,
  autoFocus,
}: {
  input: FixInput;
  form: FixFormState;
  autoFocus: boolean;
}) {
  const { dict } = useTranslation();
  const isTitle = textKindOf(input.field) === 'title';
  const problem = form.problems[input.field];

  return (
    <TextField
      name={input.field}
      value={input.value}
      onChange={(value) => form.change(input.field, value)}
      maxLength={Math.max(input.maxLength, input.text?.length ?? 0)}
      isInvalid={problem !== undefined}
      isReadOnly={form.isPublishing}
      fullWidth
      className={cn('gap-2', !isTitle && 'flex-1')}
    >
      <Label className="text-[15px] font-semibold">{fieldLabel(input.field, dict)}</Label>
      {isTitle ? (
        <Input
          variant="secondary"
          autoComplete="off"
          autoFocus={autoFocus}
          className="min-h-12 text-base sm:text-base"
        />
      ) : (
        <TextArea
          variant="secondary"
          autoComplete="off"
          autoFocus={autoFocus}
          className={TEXT_AREA}
        />
      )}
      <LengthCounter length={input.value.length} max={input.maxLength} />
      <FieldError>
        <span role="alert">{problem ? dict.fixText.problems[problem] : null}</span>
      </FieldError>
    </TextField>
  );
}

export function FixFields({ form, autoFocus }: { form: FixFormState; autoFocus: boolean }) {
  return form.inputs.map((input, index) => (
    <FixTextField
      key={input.field}
      input={input}
      form={form}
      autoFocus={autoFocus && index === 0}
    />
  ));
}

export function FixFieldsSkeleton({ fields }: { fields: readonly FixField[] }) {
  const { dict } = useTranslation();

  return fields.map((field) => {
    const isTitle = textKindOf(field) === 'title';
    return (
      <div key={field} className={cn('flex flex-col gap-2', !isTitle && 'flex-1')}>
        <span className="text-[15px] font-semibold">{fieldLabel(field, dict)}</span>
        <Skeleton
          className={cn(
            'w-full',
            isTitle ? 'h-12 rounded-xl' : 'min-h-36 flex-1 rounded-[20px] md:min-h-40',
          )}
        />
      </div>
    );
  });
}
