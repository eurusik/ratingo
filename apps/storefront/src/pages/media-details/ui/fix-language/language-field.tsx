'use client';

import { useId, useState } from 'react';
import {
  Autocomplete,
  Button,
  Description,
  FieldError,
  Header,
  Label,
  ListBox,
  SearchField,
} from '@heroui/react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { NamedLanguage, OTHER_LANGUAGE, type LanguageUse } from '@/entities/fix';
import { useTranslation } from '@/shared/i18n';
import { LanguageFlag } from '@/shared/ui';
import {
  isLanguageFound,
  type LanguageChoice,
  type LanguageChoices,
} from '@/pages/media-details/model/fix-language/language-choices';
import { RETURN_FOCUS } from '../fix-steps/step-screen';
import { NoLanguageFound } from './language-step';

const LABEL = 'text-[15px] font-semibold';

const HINT = 'text-[13px] leading-snug text-muted';

interface LanguageFieldProps {
  use: LanguageUse;
  label: string;
  hint?: string;
  value: string | null;
  error: string | null;
  isReadOnly: boolean;
}

interface LanguageStepFieldProps extends LanguageFieldProps {
  isReturning: boolean;
  onOpen: () => void;
}

export function LanguageStepField({
  use,
  label,
  hint,
  value,
  error,
  isReadOnly,
  isReturning,
  onOpen,
}: LanguageStepFieldProps) {
  const { pick } = useTranslation().dict.fixLanguage;
  const labelId = useId();
  const valueId = useId();
  const noteId = useId();
  const note = error ?? hint;

  return (
    <div className="flex flex-col gap-2">
      <span id={labelId} className={LABEL}>
        {label}
      </span>
      <Button
        variant="secondary"
        fullWidth
        isDisabled={isReadOnly}
        aria-labelledby={`${labelId} ${valueId}`}
        aria-describedby={note ? noteId : undefined}
        onPress={onOpen}
        {...(isReturning ? RETURN_FOCUS : {})}
        className="h-12 justify-start gap-2 rounded-field bg-default px-3 text-base font-normal text-foreground"
      >
        <span id={valueId} className="flex min-w-0 flex-1 text-start">
          {value ? (
            <NamedLanguage use={use} language={value} size="list" className="gap-2.5" />
          ) : (
            <span className="text-field-placeholder">{pick}</span>
          )}
        </span>
        <ChevronDown aria-hidden className="size-4 text-field-placeholder" />
      </Button>
      {note ? (
        <p
          id={noteId}
          role={error ? 'alert' : undefined}
          className={cn(HINT, error && 'text-danger')}
        >
          {note}
        </p>
      ) : null}
    </div>
  );
}

function LanguageItem({ language, name }: LanguageChoice) {
  return (
    <ListBox.Item id={language} textValue={name} className="min-h-10 gap-3">
      <LanguageFlag language={language} size="list" />
      <span className="truncate">{name}</span>
      <ListBox.ItemIndicator />
    </ListBox.Item>
  );
}

interface LanguagePopoverFieldProps extends LanguageFieldProps {
  choices: LanguageChoices;
  onPick: (language: string) => void;
}

export function LanguagePopoverField({
  choices,
  use,
  label,
  hint,
  value,
  error,
  isReadOnly,
  onPick,
}: LanguagePopoverFieldProps) {
  const { pick, search, frequent, all } = useTranslation().dict.fixLanguage;
  const [isOpen, setIsOpen] = useState(false);
  const pickOther = () => {
    onPick(OTHER_LANGUAGE);
    setIsOpen(false);
  };

  return (
    <Autocomplete
      variant="secondary"
      fullWidth
      isDisabled={isReadOnly}
      isInvalid={error !== null}
      placeholder={pick}
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      value={value}
      onChange={(next) => {
        if (next !== null) onPick(String(next));
      }}
      className="gap-2"
    >
      <Label className={LABEL}>{label}</Label>
      <Autocomplete.Trigger className="min-h-12 items-center">
        <Autocomplete.Value>
          {({ defaultChildren, isPlaceholder }) =>
            isPlaceholder || !value ? (
              defaultChildren
            ) : (
              <NamedLanguage use={use} language={value} size="list" className="gap-2.5 text-base" />
            )
          }
        </Autocomplete.Value>
        <Autocomplete.Indicator />
      </Autocomplete.Trigger>
      {hint && !error ? <Description className={HINT}>{hint}</Description> : null}
      <FieldError>
        <span role="alert">{error}</span>
      </FieldError>
      <Autocomplete.Popover>
        <Autocomplete.Filter filter={isLanguageFound}>
          <SearchField aria-label={search} variant="secondary" autoFocus className="px-2">
            <SearchField.Group>
              <SearchField.SearchIcon />
              <SearchField.Input placeholder={search} autoComplete="off" spellCheck={false} />
              <SearchField.ClearButton />
            </SearchField.Group>
          </SearchField>
          <ListBox
            className="h-72 overflow-y-auto"
            renderEmptyState={() => (
              <div className="p-3">
                <NoLanguageFound onPickOther={pickOther} />
              </div>
            )}
          >
            <ListBox.Section>
              <Header>{frequent}</Header>
              {choices.frequent.map((choice) => (
                <LanguageItem key={choice.language} {...choice} />
              ))}
            </ListBox.Section>
            <ListBox.Section>
              <Header>{all}</Header>
              {choices.all.map((choice) => (
                <LanguageItem key={choice.language} {...choice} />
              ))}
            </ListBox.Section>
          </ListBox>
        </Autocomplete.Filter>
      </Autocomplete.Popover>
    </Autocomplete>
  );
}
