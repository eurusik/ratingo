'use client';

import type { ReactNode } from 'react';
import { Skeleton } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { detailInputLabel } from '@/entities/fix';
import { FixTextField, type FixFormState, type FormCopy } from '@/features/fix-text';
import type { DetailFixField, MediaType } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import { useClientNow } from '@/shared/lib';
import { SegmentedFilter } from '@/shared/ui';
import { formatRuntime } from '@/pages/media-details/model/details-format';
import {
  factFieldsOf,
  isFutureDay,
  minutesIn,
} from '@/pages/media-details/model/fix-facts/fact-fields';
import { DateInput, ReleaseDateInput } from './date-input';
import { SourceNote, differsFromSource, type FactInputProps } from './source-note';

const AGE_RATINGS = ['0+', '6+', '12+', '16+', '18+'];

const LABEL = 'text-[15px] font-semibold';
const GRID = 'flex flex-col gap-4.5 md:grid md:grid-cols-2 md:items-start md:gap-x-4';
const WIDE_FIELDS: ReadonlySet<DetailFixField> = new Set(['media.ageRating', 'media.tagline']);

function placeOf(field: DetailFixField) {
  return cn('flex flex-col gap-2', WIDE_FIELDS.has(field) && 'md:col-span-2');
}

function RuntimeInput(props: FactInputProps) {
  const { input, form, copy } = props;
  const { dict } = useTranslation();
  const minutes = minutesIn(input.value);

  return (
    <>
      <FixTextField
        {...props}
        copy={{ ...copy, labelOf: () => dict.fixFacts.runtimeInput }}
        hint={minutes === null ? null : formatRuntime(minutes, dict.details)}
        isNumeric
        onBlur={() => form.check(input.field)}
      />
      <SourceNote {...props} />
    </>
  );
}

interface AgeInputProps extends FactInputProps {
  usCertification: string | null;
}

function AgeInput({ usCertification, ...props }: AgeInputProps) {
  const { input, form, copy } = props;
  const { hints, source } = useTranslation().dict.fixFacts;
  const label = copy.labelOf(input.field);
  const problem = form.problems[input.field];
  const emptySourceHint = usCertification
    ? interpolate(hints.usCertification, { certification: usCertification })
    : source.empty;

  return (
    <>
      <span aria-hidden className={cn(LABEL, 'text-foreground')}>
        {label}
      </span>
      <SegmentedFilter
        label={label}
        options={AGE_RATINGS.map((rating) => ({ id: rating, label: rating }))}
        value={input.value}
        onChange={(rating) => form.change(input.field, rating)}
        isDisabled={form.isPublishing}
        className="px-0"
      />
      {input.sourceText || differsFromSource(input) ? null : (
        <span className="text-[13px] leading-snug text-muted">{emptySourceHint}</span>
      )}
      <SourceNote {...props} />
      {problem ? (
        <span role="alert" className="text-xs text-danger">
          {copy.problemOf(problem)}
        </span>
      ) : null}
    </>
  );
}

function TaglineInput(props: FactInputProps) {
  const { hints } = useTranslation().dict.fixFacts;

  return (
    <>
      <FixTextField {...props} hint={hints.tagline} />
      <SourceNote {...props} />
    </>
  );
}

interface FactsInputsProps {
  type: MediaType;
  form: FixFormState<DetailFixField>;
  copy: FormCopy<DetailFixField>;
}

export function FactsInputs({ type, form, copy }: FactsInputsProps) {
  const { hints } = useTranslation().dict.fixFacts;
  const now = useClientNow();
  const valueOf = (field: DetailFixField) =>
    form.inputs.find((input) => input.field === field)?.value ?? '';
  const isAhead = (field: DetailFixField) =>
    isFutureDay(valueOf(field) || valueOf('media.releaseDate'), now);

  const inputFor = (props: FactInputProps): ReactNode => {
    switch (props.input.field) {
      case 'media.releaseDate':
        return <ReleaseDateInput {...props} type={type} />;
      case 'media.theatricalReleaseDate':
        return (
          <DateInput
            {...props}
            hint={
              isAhead(props.input.field)
                ? hints.upcomingTheatricalReleaseDate
                : hints.theatricalReleaseDate
            }
          />
        );
      case 'media.digitalReleaseDate':
        return (
          <DateInput
            {...props}
            hint={
              isAhead(props.input.field)
                ? hints.upcomingDigitalReleaseDate
                : hints.digitalReleaseDate
            }
          />
        );
      case 'media.runtime':
        return <RuntimeInput {...props} />;
      case 'media.ageRating':
        return <AgeInput {...props} usCertification={form.context.data?.usCertification ?? null} />;
      case 'media.tagline':
        return <TaglineInput {...props} />;
    }
  };

  return (
    <div className={GRID}>
      {form.inputs.map((input) => (
        <div key={input.field} className={placeOf(input.field)}>
          {inputFor({ input, form, copy })}
        </div>
      ))}
    </div>
  );
}

export function FactsSkeleton({ type }: { type: MediaType }) {
  const { fixFacts } = useTranslation().dict;

  return (
    <div className={GRID}>
      {factFieldsOf(type).map((field) => (
        <div key={field} className={placeOf(field)}>
          <span className={cn(LABEL, 'text-foreground')}>
            {detailInputLabel(field, type, fixFacts)}
          </span>
          {field === 'media.ageRating' ? (
            <span className="flex gap-1">
              {AGE_RATINGS.map((rating) => (
                <Skeleton key={rating} className="h-11 w-14.5 rounded-full" />
              ))}
            </span>
          ) : (
            <Skeleton className="h-12 w-full rounded-xl" />
          )}
        </div>
      ))}
    </div>
  );
}
