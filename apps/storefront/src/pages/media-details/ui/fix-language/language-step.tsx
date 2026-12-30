'use client';

import { useId, useState } from 'react';
import { Button } from '@heroui/react';
import { Check } from 'lucide-react';
import { OTHER_LANGUAGE, hasLanguageFlag } from '@/entities/fix';
import { useTranslation } from '@/shared/i18n';
import { LanguageFlag, ListSearch } from '@/shared/ui';
import {
  findLanguages,
  type LanguageChoice,
  type LanguageChoices,
} from '@/pages/media-details/model/fix-language/language-choices';

export function FlagSlot({ language }: { language: string }) {
  return (
    <span aria-hidden className="flex w-6 shrink-0">
      {hasLanguageFlag(language) ? <LanguageFlag language={language} size="list" /> : null}
    </span>
  );
}

export function NoLanguageFound({ onPickOther }: { onPickOther: () => void }) {
  const copy = useTranslation().dict.fixLanguage;

  return (
    <div className="flex flex-col items-start gap-3">
      <div role="status" className="flex flex-col gap-1">
        <h3 className="text-lg font-bold">{copy.noneFound.title}</h3>
        <p className="text-[15px] leading-snug text-muted">{copy.noneFound.text}</p>
      </div>
      <Button variant="secondary" onPress={onPickOther} className="min-h-tap font-semibold">
        {copy.other}
      </Button>
    </div>
  );
}

interface LanguageRowsProps {
  title?: string;
  choices: readonly LanguageChoice[];
  value: string | null;
  onPick: (language: string) => void;
}

function LanguageRows({ title, choices, value, onPick }: LanguageRowsProps) {
  const titleId = useId();

  return (
    <section aria-labelledby={title ? titleId : undefined}>
      {title ? (
        <h3 id={titleId} className="pb-1 text-[13px] font-semibold text-muted">
          {title}
        </h3>
      ) : null}
      <ul className="divide-y divide-separator">
        {choices.map(({ language, name }) => (
          <li key={language}>
            <Button
              variant="ghost"
              fullWidth
              aria-current={language === value ? 'true' : undefined}
              onPress={() => onPick(language)}
              className="h-13 justify-start gap-3 rounded-none px-0 text-base font-normal"
            >
              <FlagSlot language={language} />
              <span className="min-w-0 flex-1 truncate text-start">{name}</span>
              {language === value ? <Check aria-hidden className="size-5 text-accent" /> : null}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

interface LanguageStepProps {
  choices: LanguageChoices;
  value: string | null;
  onPick: (language: string) => void;
}

export function LanguageStep({ choices, value, onPick }: LanguageStepProps) {
  const copy = useTranslation().dict.fixLanguage;
  const [query, setQuery] = useState('');
  const found = query.trim() ? findLanguages(choices, query) : null;

  return (
    <>
      <div className="sticky top-0 z-10 -my-2 bg-overlay py-2">
        <ListSearch
          label={copy.search}
          placeholder={copy.search}
          value={query}
          onChange={setQuery}
          variant="secondary"
        />
      </div>
      {found ? null : (
        <>
          <LanguageRows
            title={copy.frequent}
            choices={choices.frequent}
            value={value}
            onPick={onPick}
          />
          <LanguageRows title={copy.all} choices={choices.all} value={value} onPick={onPick} />
        </>
      )}
      {found && found.length > 0 ? (
        <LanguageRows choices={found} value={value} onPick={onPick} />
      ) : null}
      {found?.length === 0 ? <NoLanguageFound onPickOther={() => onPick(OTHER_LANGUAGE)} /> : null}
    </>
  );
}
