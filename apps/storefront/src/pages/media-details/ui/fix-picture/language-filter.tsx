'use client';

import { Button, Dropdown, Label, ToggleButton, type Selection } from '@heroui/react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { NO_TEXT_LANGUAGE, hasLanguageFlag, nameOfLanguage } from '@/entities/fix';
import { useTranslation } from '@/shared/i18n';
import { FadingScrollRow, LanguageFlag } from '@/shared/ui';
import {
  OWN_PICTURES,
  isLanguage,
  type LanguageFilter as Filter,
  type LanguageOption,
} from '@/pages/media-details/model/fix-picture/picture-languages';

const ANY_LANGUAGE = 'any';

const CHIP = 'min-h-tap shrink-0 gap-1.5 rounded-full px-4';

const COUNT = 'tabular-nums opacity-70';

interface LanguageChoice {
  options: readonly LanguageOption[];
  total: number;
  filter: Filter;
  onChange: (filter: Filter) => void;
}

function FlagSlot({ language }: { language: string | null }) {
  return (
    <span aria-hidden className="flex w-6 shrink-0">
      {language && hasLanguageFlag(language) ? (
        <LanguageFlag language={language} size="list" />
      ) : null}
    </span>
  );
}

function LanguageMenu({ options, total, filter, onChange }: LanguageChoice) {
  const { dict, locale } = useTranslation();
  const copy = dict.fixPicture.filter;
  const choose = (selection: Selection) => {
    if (selection === 'all') return;
    const [key] = selection;
    onChange(key === ANY_LANGUAGE || key === undefined ? null : String(key));
  };

  return (
    <Dropdown.Popover placement="bottom start" className="min-w-60">
      <Dropdown.Menu
        aria-label={copy.pickLanguage}
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={[isLanguage(filter) ? filter : ANY_LANGUAGE]}
        onSelectionChange={choose}
      >
        {[{ language: null, count: total }, ...options].map(({ language, count }) => {
          const name = language
            ? nameOfLanguage(language, 'picture', dict, locale)
            : copy.anyLanguage;
          return (
            <Dropdown.Item
              key={language ?? ANY_LANGUAGE}
              id={language ?? ANY_LANGUAGE}
              textValue={name}
            >
              <FlagSlot language={language} />
              <Label>{name}</Label>
              <span className="ms-auto text-muted tabular-nums">{count}</span>
              <Dropdown.ItemIndicator />
            </Dropdown.Item>
          );
        })}
      </Dropdown.Menu>
    </Dropdown.Popover>
  );
}

export function LanguageFilterStep({ options, total, filter, onChange }: LanguageChoice) {
  const { dict, locale } = useTranslation();

  return (
    <ul className="divide-y divide-separator">
      {[{ language: null, count: total }, ...options].map(({ language, count }) => {
        const isPicked = isLanguage(filter) ? filter === language : language === null;
        return (
          <li key={language ?? ANY_LANGUAGE}>
            <Button
              variant="ghost"
              fullWidth
              aria-current={isPicked ? 'true' : undefined}
              onPress={() => onChange(language)}
              className="h-13 justify-start gap-3 rounded-none px-0 text-base font-normal"
            >
              <FlagSlot language={language} />
              <span className="min-w-0 flex-1 truncate text-start">
                {language
                  ? nameOfLanguage(language, 'picture', dict, locale)
                  : dict.fixPicture.filter.anyLanguage}
              </span>
              <span className="text-muted tabular-nums">{count}</span>
              <span className="flex w-5 shrink-0 justify-end">
                {isPicked ? <Check aria-hidden className="size-5 text-accent" /> : null}
              </span>
            </Button>
          </li>
        );
      })}
    </ul>
  );
}

interface LanguageFilterProps extends LanguageChoice {
  withoutText: number;
  own: number;
  onOpenStep?: () => void;
}

export function LanguageFilter({ withoutText, own, onOpenStep, ...choice }: LanguageFilterProps) {
  const { dict, locale } = useTranslation();
  const copy = dict.fixPicture.filter;
  const { total, filter, onChange } = choice;
  const language = isLanguage(filter) ? filter : null;
  const pickedName = language ? nameOfLanguage(language, 'picture', dict, locale) : null;
  const languageButton = (
    <Button
      variant="secondary"
      size="sm"
      aria-label={pickedName ? `${copy.pickLanguage}: ${pickedName}` : copy.pickLanguage}
      onPress={onOpenStep}
      className={cn(CHIP, language ? 'bg-accent-soft text-accent' : 'bg-default text-foreground')}
    >
      {language && hasLanguageFlag(language) ? <LanguageFlag language={language} /> : null}
      {pickedName ?? copy.language}
      <ChevronDown aria-hidden className="size-4" />
    </Button>
  );

  return (
    <FadingScrollRow
      activeKey={filter ?? ANY_LANGUAGE}
      contentKey={`${total}:${withoutText}:${own}`}
    >
      <div role="group" aria-label={copy.pickLanguage} className="flex w-max gap-1">
        <ToggleButton
          size="sm"
          isSelected={filter === null}
          onChange={() => onChange(null)}
          className={CHIP}
        >
          {copy.all}
          <span className={COUNT}>{total}</span>
        </ToggleButton>
        {onOpenStep ? (
          languageButton
        ) : (
          <Dropdown>
            {languageButton}
            <LanguageMenu {...choice} />
          </Dropdown>
        )}
        {withoutText > 0 ? (
          <ToggleButton
            size="sm"
            isSelected={filter === NO_TEXT_LANGUAGE}
            onChange={() => onChange(NO_TEXT_LANGUAGE)}
            className={CHIP}
          >
            {dict.fixLanguage.none.picture}
            <span className={COUNT}>{withoutText}</span>
          </ToggleButton>
        ) : null}
        {own > 0 ? (
          <ToggleButton
            size="sm"
            isSelected={filter === OWN_PICTURES}
            onChange={() => onChange(OWN_PICTURES)}
            className={CHIP}
          >
            {copy.own}
            <span className={COUNT}>{own}</span>
          </ToggleButton>
        ) : null}
      </div>
    </FadingScrollRow>
  );
}
