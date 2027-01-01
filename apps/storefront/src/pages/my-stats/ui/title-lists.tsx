'use client';

import type { ReactNode } from 'react';
import { Button } from '@heroui/react';
import { formatWatchTime } from '@/entities/library';
import type { WatchStats } from '@/shared/api';
import { formatCount, formatNumber, interpolate, useTranslation } from '@/shared/i18n';
import { AppearingReveal, MediaRow, RowStatus } from '@/shared/ui';
import { mediaRow, titleRow } from '../model/title-rows';

export const LIST_TITLE = 'pt-4 pb-1 text-xl font-extrabold md:text-2xl';

const FIRST_TITLES = 5;

type PeriodTitle = WatchStats['titles'][number];

function TitleSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className={LIST_TITLE}>
        {title}
      </h3>
      {children}
    </section>
  );
}

function TitleRows({ titles }: { titles: readonly PeriodTitle[] }) {
  const { dict, locale } = useTranslation();

  return (
    <ul className="flex flex-col">
      {titles.map((title) => {
        const { id, minutes, ...row } = titleRow(title, dict, locale);
        return (
          <li key={id}>
            <MediaRow
              {...row}
              action={
                minutes > 0 ? (
                  <span className="shrink-0 text-[15px] font-bold tabular-nums md:text-base">
                    {formatWatchTime(minutes, dict.stats.time, locale)}
                  </span>
                ) : null
              }
            />
          </li>
        );
      })}
    </ul>
  );
}

interface WatchedTitlesProps {
  title: string;
  titles: readonly PeriodTitle[];
  isExpanded: boolean;
  onExpand: () => void;
}

export function WatchedTitles({ title, titles, isExpanded, onExpand }: WatchedTitlesProps) {
  const { dict, locale } = useTranslation();
  const rest = titles.slice(FIRST_TITLES);

  return (
    <TitleSection id="stats-titles" title={title}>
      <TitleRows titles={titles.slice(0, FIRST_TITLES)} />
      {rest.length > 0 && isExpanded ? (
        <AppearingReveal>
          <TitleRows titles={rest} />
        </AppearingReveal>
      ) : null}
      {rest.length > 0 && !isExpanded ? (
        <div className="flex justify-center pt-2">
          <Button
            variant="secondary"
            onPress={onExpand}
            className="min-h-tap rounded-full px-5 tabular-nums"
          >
            {interpolate(dict.stats.showAll, { count: formatNumber(locale, titles.length) })}
          </Button>
        </div>
      ) : null}
    </TitleSection>
  );
}

export function MostRewatched({ titles }: { titles: WatchStats['mostRewatched'] }) {
  const { dict, locale } = useTranslation();
  if (titles.length === 0) return null;

  return (
    <TitleSection id="stats-rewatched" title={dict.stats.mostRewatched}>
      <ul className="flex flex-col">
        {titles.map(({ media, times }) => {
          const { id, ...row } = mediaRow(media, dict);
          return (
            <li key={id}>
              <MediaRow
                {...row}
                status={
                  <RowStatus>{formatCount(times, dict.stats.rewatchCount, locale)}</RowStatus>
                }
              />
            </li>
          );
        })}
      </ul>
    </TitleSection>
  );
}
