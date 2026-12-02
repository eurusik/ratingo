'use client';

import { memo } from 'react';
import { cn } from '@ratingo/web-core/lib';
import { useTranslation, type Dictionary, type Locale } from '@/shared/i18n';
import { capitalizeFirst } from '@/shared/lib';
import { dayHeadingId, daySectionProps } from '../lib/day-anchor';
import { addDays, type DateKey } from '../model/calendar-dates';
import { formatDay } from '../model/calendar-format';
import { dayCount, dayCountLabel } from '../model/day-count';
import type { CalendarDay, CountKind } from '../model/week-layout';
import { DAY_HEADER, DAY_LABEL_TEXT, DAY_SECTION } from './calendar-layout';
import { DayReleases } from './day-releases';

function relativeDayName(key: DateKey, today: DateKey, dict: Dictionary): string | undefined {
  if (key === today) return dict.calendar.today;
  if (key === addDays(today, 1)) return dict.calendar.tomorrow;
  return undefined;
}

interface DayHeading {
  label: string;
  phoneDate: string;
  desktopDate: string;
}

function dayHeading(key: DateKey, today: DateKey, dict: Dictionary, locale: Locale): DayHeading {
  const relative = relativeDayName(key, today, dict);
  if (relative) {
    return {
      label: relative,
      phoneDate: formatDay(locale, key, 'weekdayDayMonthShort'),
      desktopDate: formatDay(locale, key, 'weekdayDayMonth'),
    };
  }
  return {
    label: capitalizeFirst(formatDay(locale, key, 'weekdayLong')),
    phoneDate: formatDay(locale, key, 'dayMonthShort'),
    desktopDate: formatDay(locale, key, 'dayMonth'),
  };
}

export const CalendarDaySection = memo(function CalendarDaySection({
  day,
  today,
  kind,
}: {
  day: CalendarDay;
  today: DateKey;
  kind: CountKind;
}) {
  const { dict, locale } = useTranslation();
  const headingId = dayHeadingId(day.key);
  const { label, phoneDate, desktopDate } = dayHeading(day.key, today, dict, locale);
  const counted = dayCount(day, kind);

  return (
    <section
      {...daySectionProps(day.key)}
      aria-labelledby={headingId}
      tabIndex={-1}
      className={cn(DAY_SECTION, 'outline-none')}
    >
      <h3 id={headingId} className={DAY_HEADER}>
        <span className="flex min-w-0 items-baseline gap-2 md:gap-2.5">
          <span
            className={cn(DAY_LABEL_TEXT, day.key === today ? 'text-accent' : 'text-foreground')}
          >
            {label}
          </span>
          <span className="truncate md:hidden">{phoneDate}</span>
          <span className="truncate max-md:hidden">{desktopDate}</span>
        </span>
        {counted.count > 0 ? (
          <span className="shrink-0 tabular-nums">{dayCountLabel(counted, dict, locale)}</span>
        ) : null}
      </h3>
      <DayReleases day={day} />
    </section>
  );
});
