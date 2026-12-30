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
import { FixRules, siteTextOf, textKindOf, textNameOf, type RuleTopic } from '@/entities/fix';
import type { TextFixField } from '@/shared/api';
import { interpolate, useTranslation, type Dictionary } from '@/shared/i18n';
import { sameTitle } from '@/shared/lib';
import type { FixFormState, FixInput } from '../model/use-fix-form';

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

export function fieldLabel(field: TextFixField, dict: Dictionary): string {
  return field === 'episode.overview'
    ? dict.fixText.fields.episodeOverview
    : dict.fixText.fields[textNameOf(field)];
}

function fieldHint(field: TextFixField, form: FixFormState, dict: Dictionary): string | null {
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
      <FieldHeading topic={ruleTopicOf(input.field)}>
        <Label className={LABEL}>{fieldLabel(input.field, dict)}</Label>
      </FieldHeading>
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
      <FieldNote
        hint={fieldHint(input.field, form, dict)}
        length={input.value.length}
        max={input.maxLength}
      />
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
