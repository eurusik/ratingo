'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { parseDate } from '@internationalized/date';
import {
  Checkbox,
  DateField,
  Description,
  FieldError,
  Input,
  Label,
  TextField,
} from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { isYearOnly } from '@/entities/fix';
import { FixTextField } from '@/features/fix-text';
import type { MediaType } from '@/shared/api';
import { TOUCH_MEDIA_QUERY } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { useClientNow, useMediaQuery } from '@/shared/lib';
import { isFutureDay, isIsoDay, yearOf } from '@/pages/media-details/model/fix-facts/fact-fields';
import { isPartlyWritten } from './partly-written';
import { SourceNote, type FactInputProps } from './source-note';

const LABEL = 'text-[15px] font-semibold';

interface DateInputProps extends FactInputProps {
  hint?: string;
  note?: ReactNode;
}

type DateVariantProps = Omit<DateInputProps, 'note'>;

function DateFooter({ input, form, copy, hint }: DateVariantProps) {
  const problem = form.problems[input.field];

  return (
    <>
      {hint ? (
        <Description className="text-[13px] leading-snug text-muted">{hint}</Description>
      ) : null}
      <FieldError>
        <span role="alert">{problem ? copy.problemOf(problem) : null}</span>
      </FieldError>
    </>
  );
}

function DateInParts(props: DateVariantProps) {
  const { input, form, copy } = props;
  const { field, value } = input;
  const date = useMemo(() => (isIsoDay(value) ? parseDate(value) : null), [value]);

  return (
    <DateField
      data-fact-date={field}
      value={date}
      onChange={(next) => form.change(field, next?.toString() ?? '')}
      onBlur={(event) => {
        const isPartial = isPartlyWritten(event.currentTarget);
        form.check(field, isPartial ? 'incomplete' : undefined);
      }}
      isInvalid={form.problems[field] !== undefined}
      isReadOnly={form.isPublishing}
      fullWidth
      className="gap-2"
    >
      <Label className={LABEL}>{copy.labelOf(field)}</Label>
      <DateField.Group variant="secondary" fullWidth className="min-h-12 text-base">
        <DateField.Input className="text-base">
          {(segment) => <DateField.Segment segment={segment} />}
        </DateField.Input>
      </DateField.Group>
      <DateFooter {...props} />
    </DateField>
  );
}

function DateFromPicker(props: DateVariantProps) {
  const { input, form, copy } = props;
  const { field, value } = input;
  const { none } = useTranslation().dict.fixFacts;

  return (
    <TextField
      type="date"
      name={field}
      value={value}
      onChange={(next) => form.change(field, next)}
      onBlur={() => form.check(field)}
      isInvalid={form.problems[field] !== undefined}
      isReadOnly={form.isPublishing}
      fullWidth
      className="gap-2"
    >
      <Label className={LABEL}>{copy.labelOf(field)}</Label>
      <span className="relative flex">
        <Input
          variant="secondary"
          className={cn(
            'min-h-12 w-full appearance-none text-start text-base tabular-nums sm:text-base [&::-webkit-date-and-time-value]:text-start',
            !value && 'text-transparent [&::-webkit-datetime-edit]:opacity-0',
          )}
        />
        {value ? null : (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-base text-muted"
          >
            {none}
          </span>
        )}
      </span>
      <DateFooter {...props} />
    </TextField>
  );
}

export function DateInput({ note, ...props }: DateInputProps) {
  const isTouch = useMediaQuery(TOUCH_MEDIA_QUERY);

  return (
    <div className="flex flex-col gap-2">
      {isTouch ? <DateFromPicker {...props} /> : <DateInParts {...props} />}
      {note ?? <SourceNote {...props} />}
    </div>
  );
}

interface ReleaseDateInputProps extends FactInputProps {
  type: MediaType;
}

export function ReleaseDateInput({ type, ...props }: ReleaseDateInputProps) {
  const { input, form, copy } = props;
  const { field, value, text } = input;
  const { fixFacts } = useTranslation().dict;
  const now = useClientNow();
  const [chosen, setChosen] = useState<boolean>();
  const isYear = chosen ?? isYearOnly(value);
  const note = (
    <SourceNote input={input} form={form} copy={copy} onRestore={() => setChosen(undefined)} />
  );

  const choose = (isSelected: boolean) => {
    setChosen(isSelected);
    const day = text && isIsoDay(text) ? text : '';
    form.change(field, isSelected ? yearOf(value || text) : day);
  };

  return (
    <div className="flex flex-col gap-3">
      {isYear ? (
        <div className="flex flex-col gap-2">
          <FixTextField
            input={input}
            form={form}
            copy={{ ...copy, labelOf: () => fixFacts.releaseYear[type] }}
            hint={fixFacts.hints.releaseDate}
            isNumeric
            onBlur={() => form.check(field)}
          />
          {note}
        </div>
      ) : (
        <DateInput {...props} hint={fixFacts.hints.releaseDate} note={note} />
      )}
      {isYear || !isFutureDay(value, now) ? (
        <Checkbox
          variant="secondary"
          isSelected={isYear}
          onChange={choose}
          isReadOnly={form.isPublishing}
          className="-my-1.5 min-h-tap flex-row! items-center gap-2.5"
        >
          <Checkbox.Control className="border border-border">
            <Checkbox.Indicator />
          </Checkbox.Control>
          <Checkbox.Content>
            <Label className="text-[15px]">{fixFacts.yearOnly}</Label>
          </Checkbox.Content>
        </Checkbox>
      ) : null}
    </div>
  );
}
