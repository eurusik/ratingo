'use client';

import type { ReactNode } from 'react';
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
import {
  FixRules,
  siteTextOf,
  textKindOf,
  type RuleTopic,
  type WrittenField,
} from '@/entities/fix';
import type { TextFixField } from '@/shared/api';
import { DESKTOP_MEDIA_QUERY } from '@/shared/config';
import { interpolate, useTranslation, type Dictionary } from '@/shared/i18n';
import { sameTitle, useMediaQuery } from '@/shared/lib';
import type { FixFormState, FixInput } from '../model/use-fix-form';
import { fieldLabel, type FormCopy } from './form-copy';

const NEAR_LIMIT_SHARE = 0.8;

const TEXT_AREA =
  'min-h-36 w-full flex-1 resize-none rounded-[20px] px-4 py-3.5 text-base leading-normal wrap-anywhere sm:text-base md:min-h-40';

const LABEL = 'text-[15px] font-semibold';

function ruleTopicOf(field: TextFixField): RuleTopic | null {
  if (field === 'media.originalTitle' || field === 'media.englishTitle') return null;
  return textKindOf(field);
}

function FieldHeading({ topic, children }: { topic: RuleTopic | null; children: ReactNode }) {
  if (!topic) return children;
  return (
    <span className="flex items-center justify-between gap-3">
      {children}
      <FixRules topic={topic} />
    </span>
  );
}

function fieldHint(
  field: TextFixField,
  form: FixFormState<TextFixField>,
  dict: Dictionary,
): string | null {
  if (field !== 'media.originalTitle' && field !== 'media.englishTitle') return null;
  const title = siteTextOf(form.context.data, 'media.title') ?? '';
  const original = siteTextOf(form.context.data, 'media.originalTitle') ?? '';
  const copy =
    dict.fixText.hints[field === 'media.originalTitle' ? 'originalTitle' : 'englishTitle'];
  return interpolate(sameTitle(title, original) ? copy.same : copy.shown, { original });
}

function FieldNote({ hint, length, max }: { hint: string | null; length: number; max: number }) {
  const { dict } = useTranslation();
  const isNearLimit = length >= max * NEAR_LIMIT_SHARE;
  if (!hint && !isNearLimit) return null;

  return (
    <Description className="flex gap-3 text-[13px] leading-snug text-muted">
      {hint ? <span className="min-w-0 wrap-anywhere">{hint}</span> : null}
      {isNearLimit ? (
        <span className="ms-auto shrink-0 text-xs leading-[inherit] tabular-nums">
          {interpolate(dict.fixText.counter, { count: length, max })}
        </span>
      ) : null}
    </Description>
  );
}

interface FixTextFieldProps<Field extends WrittenField> {
  input: FixInput<Field>;
  form: FixFormState<Field>;
  copy: FormCopy<Field>;
  topic?: RuleTopic | null;
  hint?: string | null;
  isLong?: boolean;
  autoFocus?: boolean;
  isNumeric?: boolean;
  onBlur?: () => void;
}

export function FixTextField<Field extends WrittenField>({
  input,
  form,
  copy,
  topic = null,
  hint = null,
  isLong = false,
  autoFocus = false,
  isNumeric = false,
  onBlur,
}: FixTextFieldProps<Field>) {
  const problem = form.problems[input.field];
  const maxLength = input.maxLength ?? Infinity;

  return (
    <TextField
      name={input.field}
      value={input.value}
      onChange={(value) => form.change(input.field, value)}
      onBlur={onBlur}
      inputMode={isNumeric ? 'numeric' : undefined}
      maxLength={input.maxLength ? Math.max(input.maxLength, input.text?.length ?? 0) : undefined}
      isInvalid={problem !== undefined}
      isReadOnly={form.isPublishing}
      fullWidth
      className={cn('gap-2', isLong && 'flex-1')}
    >
      <FieldHeading topic={topic}>
        <Label className={LABEL}>{copy.labelOf(input.field)}</Label>
      </FieldHeading>
      {isLong ? (
        <TextArea
          variant="secondary"
          autoComplete="off"
          autoFocus={autoFocus}
          className={TEXT_AREA}
        />
      ) : (
        <Input
          variant="secondary"
          autoComplete="off"
          autoFocus={autoFocus}
          className={cn('min-h-12 text-base sm:text-base', isNumeric && 'tabular-nums')}
        />
      )}
      <FieldNote hint={hint} length={input.value.length} max={maxLength} />
      <FieldError>
        <span role="alert">{problem ? copy.problemOf(problem) : null}</span>
      </FieldError>
    </TextField>
  );
}

interface FixFieldsProps {
  form: FixFormState<TextFixField>;
  copy: FormCopy<TextFixField>;
}

export function FixFields({ form, copy }: FixFieldsProps) {
  const { dict } = useTranslation();
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);

  return form.inputs.map((input, index) => (
    <FixTextField
      key={input.field}
      input={input}
      form={form}
      copy={copy}
      topic={ruleTopicOf(input.field)}
      hint={fieldHint(input.field, form, dict)}
      isLong={textKindOf(input.field) === 'overview'}
      autoFocus={isDesktop && index === 0}
    />
  ));
}

export function FixFieldsSkeleton({ fields }: { fields: readonly TextFixField[] }) {
  const { dict } = useTranslation();

  return fields.map((field) => {
    const isTitle = textKindOf(field) === 'title';
    return (
      <div key={field} className={cn('flex flex-col gap-2', !isTitle && 'flex-1')}>
        <FieldHeading topic={ruleTopicOf(field)}>
          <span className={LABEL}>{fieldLabel(field, dict)}</span>
        </FieldHeading>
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
