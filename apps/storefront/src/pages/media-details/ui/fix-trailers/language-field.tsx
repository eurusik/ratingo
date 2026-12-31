'use client';

import { useId } from 'react';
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
import { OTHER_LANGUAGE, TrailerLanguage } from '@/entities/fix';
import { useTranslation } from '@/shared/i18n';
import {
  isLanguageFound,
  type LanguageChoice,
  type LanguageChoices,
} from '@/pages/media-details/model/fix-trailers/language-choices';
import { RETURN_FOCUS } from '../fix-steps/step-screen';
import { FlagSlot, NoLanguageFound } from './language-step';

const LABEL = 'text-[15px] font-semibold';

const HINT = 'text-[13px] leading-snug text-muted';

interface LanguageFieldProps {
  value: string | null;
  error: string | null;
  isReadOnly: boolean;
}

interface LanguageStepFieldProps extends LanguageFieldProps {
  isReturning: boolean;
  onOpen: () => void;
}

export function LanguageStepField({
  value,
  error,
  isReadOnly,
  isReturning,
  onOpen,
}: LanguageStepFieldProps) {
  const { languages } = useTranslation().dict.fixTrailer;
  const labelId = useId();
  const valueId = useId();
  const noteId = useId();

  return (
    <div className="flex flex-col gap-2">
      <span id={labelId} className={LABEL}>
        {languages.label}
      </span>
      <Button
        variant="secondary"
        fullWidth
        isDisabled={isReadOnly}
        aria-labelledby={`${labelId} ${valueId}`}
        aria-describedby={noteId}
        onPress={onOpen}
        {...(isReturning ? RETURN_FOCUS : {})}
        className="h-12 justify-start gap-2 rounded-field bg-default px-3 text-base font-normal text-foreground"
      >
        <span id={valueId} className="flex min-w-0 flex-1 text-start">
          {value ? (
            <TrailerLanguage language={value} size="list" className="gap-2.5" />
          ) : (
            <span className="text-field-placeholder">{languages.pick}</span>
          )}
        </span>
        <ChevronDown aria-hidden className="size-4 text-field-placeholder" />
      </Button>
      <p
        id={noteId}
        role={error ? 'alert' : undefined}
        className={cn(HINT, error && 'text-danger')}
      >
        {error ?? languages.hint}
      </p>
    </div>
  );
}

function LanguageItem({ language, name }: LanguageChoice) {
  return (
    <ListBox.Item id={language} textValue={name} className="min-h-10 gap-3">
      <FlagSlot language={language} />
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
  value,
  error,
  isReadOnly,
  onPick,
}: LanguagePopoverFieldProps) {
  const { languages } = useTranslation().dict.fixTrailer;

  return (
    <Autocomplete
      variant="secondary"
      fullWidth
      isDisabled={isReadOnly}
      isInvalid={error !== null}
      placeholder={languages.pick}
      value={value}
      onChange={(next) => {
        if (next !== null) onPick(String(next));
      }}
      className="gap-2"
    >
      <Label className={LABEL}>{languages.label}</Label>
      <Autocomplete.Trigger className="min-h-12 items-center">
        <Autocomplete.Value>
          {({ defaultChildren, isPlaceholder }) =>
            isPlaceholder || !value ? (
              defaultChildren
            ) : (
              <TrailerLanguage language={value} size="list" className="gap-2.5 text-base" />
            )
          }
        </Autocomplete.Value>
        <Autocomplete.Indicator />
      </Autocomplete.Trigger>
      {error ? null : <Description className={HINT}>{languages.hint}</Description>}
      <FieldError>
        <span role="alert">{error}</span>
      </FieldError>
      <Autocomplete.Popover>
        <Autocomplete.Filter filter={isLanguageFound}>
          <SearchField aria-label={languages.search} variant="secondary" autoFocus className="px-2">
            <SearchField.Group>
              <SearchField.SearchIcon />
              <SearchField.Input
                placeholder={languages.search}
                autoComplete="off"
                spellCheck={false}
              />
              <SearchField.ClearButton />
            </SearchField.Group>
          </SearchField>
          <ListBox
            className="h-72 overflow-y-auto"
            renderEmptyState={() => (
              <div className="p-3">
                <NoLanguageFound onPickOther={() => onPick(OTHER_LANGUAGE)} />
              </div>
            )}
          >
            <ListBox.Section>
              <Header>{languages.frequent}</Header>
              {choices.frequent.map((choice) => (
                <LanguageItem key={choice.language} {...choice} />
              ))}
            </ListBox.Section>
            <ListBox.Section>
              <Header>{languages.all}</Header>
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
