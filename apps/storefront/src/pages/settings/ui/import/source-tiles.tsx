'use client';

import { Chip, Radio, RadioGroup } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { useTranslation } from '@/shared/i18n';
import {
  IMPORT_SOURCES,
  UPCOMING_SOURCES,
  isImportSource,
  type ImportSource,
  type ListedSource,
} from '@/pages/settings/model/import/import-sources';
import { CHOICE_TILE } from './choice-tile';
import { SourceMark } from './source-mark';

function SourceTile({ source }: { source: ListedSource }) {
  const { dict } = useTranslation();
  const copy = dict.settings.import;
  const isUpcoming = !isImportSource(source);

  return (
    <Radio value={source} isDisabled={isUpcoming} className="min-w-0 flex-1">
      <Radio.Content className={cn(CHOICE_TILE, 'p-3.5')}>
        <SourceMark source={source} className="size-10" />
        <span translate="no" className="min-w-0 flex-1 truncate text-[15px] font-bold">
          {copy.sources[source].name}
        </span>
        {isUpcoming ? (
          <Chip size="sm" className="font-bold">
            {copy.source.soon}
          </Chip>
        ) : null}
      </Radio.Content>
    </Radio>
  );
}

interface SourceTilesProps {
  labelId: string;
  value?: ImportSource;
  onChange: (source: ImportSource) => void;
}

export function SourceTiles({ labelId, value, onChange }: SourceTilesProps) {
  return (
    <RadioGroup
      aria-labelledby={labelId}
      orientation="horizontal"
      value={value ?? null}
      onChange={(next) => {
        if (isImportSource(next)) onChange(next);
      }}
      className="flex flex-row gap-2.5"
    >
      {[...IMPORT_SOURCES, ...UPCOMING_SOURCES].map((source) => (
        <SourceTile key={source} source={source} />
      ))}
    </RadioGroup>
  );
}
