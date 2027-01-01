'use client';

import { useState, type ReactNode } from 'react';
import { parseDate } from '@internationalized/date';
import { Checkbox, DateField, Description, FieldError, Label } from '@heroui/react';
import { isYearOnly } from '@/entities/fix';
import { FixTextField } from '@/features/fix-text';
import type { MediaType } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { useClientNow } from '@/shared/lib';
import { isFutureDay, isIsoDay, yearOf } from '@/pages/media-details/model/fix-facts/fact-fields';
import { isPartlyWritten } from './partly-written';
import { SourceNote, type FactInputProps } from './source-note';

interface DateInputProps extends FactInputProps {
  hint?: string;
  note?: ReactNode;
}

export function DateInput({
  input,
  form,
  copy,
  hint,
  note = <SourceNote input={input} form={form} copy={copy} />,
}: DateInputProps) {
  const { field, value } = input;
  const problem = form.problems[field];

  return (
    <DateField
      data-fact-date={field}
      value={isIsoDay(value) ? parseDate(value) : null}
      onChange={(date) => form.change(field, date?.toString() ?? '')}
      onBlur={(event) => {
        const isPartial = isPartlyWritten(event.currentTarget);
        form.check(field, isPartial ? 'incomplete' : undefined);
      }}
      isInvalid={problem !== undefined}
      isReadOnly={form.isPublishing}
      fullWidth
      className="gap-2"
    >
      <Label className="text-[15px] font-semibold">{copy.labelOf(field)}</Label>
      <DateField.Group variant="secondary" fullWidth className="min-h-12 text-base">
        <DateField.Input className="text-base">
          {(segment) => <DateField.Segment segment={segment} />}
        </DateField.Input>
      </DateField.Group>
      {hint ? (
        <Description className="text-[13px] leading-snug text-muted">{hint}</Description>
      ) : null}
      {note}
      <FieldError>
        <span role="alert">{problem ? copy.problemOf(problem) : null}</span>
      </FieldError>
    </DateField>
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
          <Checkbox.Control>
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
