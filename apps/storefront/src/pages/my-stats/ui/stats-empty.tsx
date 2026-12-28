'use client';

import { Button } from '@heroui/react';
import { inWatchPeriod, type WatchPeriod } from '@/entities/library';
import type { WatchStats } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import { capitalizeFirst } from '@/shared/lib';
import { EmptyPage, MASCOT_CARD_ACTION } from '@/shared/ui';
import { monthTitle } from '../model/period-names';
import { isYearKey } from '../model/stats-period';
import { showStatsPeriod } from '../model/use-stats-period';

function ShowButton({ period, label }: { period: WatchPeriod; label: string }) {
  return (
    <Button className={MASCOT_CARD_ACTION} onPress={() => showStatsPeriod(period)}>
      {label}
    </Button>
  );
}

export function StatsEmpty({ stats, now }: { stats: WatchStats; now: number }) {
  const { dict, locale } = useTranslation();
  const { mode, key, isCurrent, latestWatchedKey } = stats.period;
  const { newcomer, undated, current, past, show, yearName } = dict.stats.empty;

  if (stats.isEmptyHistory || key === null) {
    return <EmptyPage mascot="curious" titleAs="h3" {...newcomer} />;
  }
  if (latestWatchedKey === null) {
    return (
      <EmptyPage mascot="curious" titleAs="h3" title={undated.title} text={undated.text}>
        <ShowButton period={{ mode: 'all' }} label={undated.action} />
      </EmptyPage>
    );
  }

  const nameOf = (periodKey: string) =>
    isYearKey(periodKey)
      ? interpolate(yearName, { year: periodKey })
      : monthTitle(periodKey, now, locale);
  const title = isCurrent
    ? interpolate(current.title, { period: nameOf(key) })
    : interpolate(past.title, { period: inWatchPeriod(key, now, dict.stats) });

  return (
    <EmptyPage
      mascot="curious"
      titleAs="h3"
      title={capitalizeFirst(title, locale)}
      text={isCurrent ? current.text : past.text}
    >
      <ShowButton
        period={{ mode, at: latestWatchedKey }}
        label={interpolate(show, { period: nameOf(latestWatchedKey) })}
      />
    </EmptyPage>
  );
}
