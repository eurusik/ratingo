'use client';

import { Button } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { FileText, X } from 'lucide-react';
import { formatCount, interpolate, useTranslation } from '@/shared/i18n';
import type { ImportFile, ReadyFile } from '@/pages/settings/model/import/import-file';
import type { ImportSource } from '@/pages/settings/model/import/import-sources';
import { uniqueItems } from '@/pages/settings/model/import/import-summary';
import { useEmptyFileText, useSkippedTemplate } from './source-copy';
import { CARD_LIST } from '../settings-card';

function useFileSummary(source: ImportSource) {
  const { dict, locale } = useTranslation();
  const copy = dict.settings.import;
  const skippedTemplate = useSkippedTemplate(source, copy.files.skipped);
  const count = (forms: typeof copy.titles, value: number) => formatCount(value, forms, locale);

  return (file: ReadyFile) => {
    const items = uniqueItems(file.items);
    const inState = (state: ReadyFile['items'][number]['state']) =>
      items.filter((item) => item.state === state).length;
    const episodes = items.reduce((sum, item) => sum + (item.episodes?.length ?? 0), 0);
    const watched = inState('completed');
    const watchedForms = file.kind === 'ratings' ? copy.ratings : copy.titles;
    const flows: Array<[number, string, typeof copy.titles]> = [
      [watched, copy.files.toHistory, watchedForms],
      [inState('watching'), copy.files.toWatching, copy.titles],
      [inState('dropped'), copy.files.toDropped, copy.titles],
      [inState('planned'), copy.files.toPlan, copy.titles],
    ];
    const parts = [
      ...flows.map(
        ([value, template, forms]) =>
          value > 0 && interpolate(template, { count: count(forms, value) }),
      ),
      episodes > 0 &&
        interpolate(copy.files.toProgress, { count: count(copy.episodeCount, episodes) }),
      file.skippedRows > 0 &&
        interpolate(skippedTemplate, { rows: count(copy.rows, file.skippedRows) }),
    ];
    return parts.filter(Boolean).join(' · ');
  };
}

interface FileListProps {
  files: readonly ImportFile[];
  source: ImportSource;
  onRemove: (id: string) => void;
}

export function FileList({ files, source, onRemove }: FileListProps) {
  const { dict } = useTranslation();
  const copy = dict.settings.import.files;
  const sourceName = dict.settings.import.sources[source].from;
  const emptyText = useEmptyFileText(source, copy.problems.empty);
  const summarize = useFileSummary(source);

  if (files.length === 0) return null;

  return (
    <ul aria-label={copy.listLabel} className={cn(CARD_LIST, 'md:px-4.5')}>
      {files.map((file) => {
        const isRejected = file.status === 'rejected';
        return (
          <li key={file.id} className="flex min-h-16 items-center gap-3 py-2.5 md:gap-3.5">
            <span
              aria-hidden
              className={cn(
                'flex size-10 shrink-0 items-center justify-center rounded-[10px]',
                isRejected ? 'bg-danger/15 text-danger' : 'bg-success/15 text-success',
              )}
            >
              <FileText className="size-5" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span translate="no" className="truncate text-[15px] font-semibold">
                {file.name}
              </span>
              {isRejected ? (
                <span role="alert" className="text-[13px] text-danger md:text-sm">
                  {file.problem === 'empty'
                    ? emptyText
                    : interpolate(copy.problems[file.problem], { source: sourceName })}
                </span>
              ) : (
                <span className="text-[13px] text-muted md:text-sm">{summarize(file)}</span>
              )}
            </span>
            <Button
              isIconOnly
              variant="ghost"
              aria-label={interpolate(copy.remove, { name: file.name })}
              onPress={() => onRemove(file.id)}
              className="size-11 shrink-0 rounded-full text-muted"
            >
              <X aria-hidden className="size-4.5" />
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
