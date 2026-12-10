'use client';

import { Check, Clock } from 'lucide-react';
import { cn, pluralize } from '@ratingo/web-core/lib';
import { interpolate, useTranslation, type Dictionary, type Locale } from '@/shared/i18n';
import { capitalizeFirst } from '@/shared/lib';
import { FOLD_FRAME, FOLD_ROW, Fold } from '@/shared/ui';
import { dayHeadingId, daySectionProps } from '../lib/day-anchor';
import { formatDay } from '../model/calendar-format';
import { summarizePast, type CalendarDay, type PastSummary } from '../model/week-layout';
import { useCalendarContext } from './calendar-context';
import { DayReleases } from './day-releases';

function pastLabel(
  summary: PastSummary,
  { dict, locale }: { dict: Dictionary; locale: Locale },
): string {
  if (summary.kind === 'allWatched') return dict.calendar.past.allWatched;
  const forms = dict.calendar.past[summary.kind];
  return interpolate(pluralize(summary.count, forms, locale), { count: summary.count });
}

function PastDaySection({ day }: { day: CalendarDay }) {
  const { locale } = useTranslation();
  const headingId = dayHeadingId(day.key);

  return (
    <section
      {...daySectionProps(day.key)}
      aria-labelledby={headingId}
      tabIndex={-1}
      className="border-t border-separator pt-2 outline-none"
    >
      <h3 id={headingId} className="text-[13px] font-semibold text-muted">
        {capitalizeFirst(formatDay(locale, day.key, 'weekdayDayMonth'))}
      </h3>
      <DayReleases day={day} />
    </section>
  );
}

interface PastDaysProps {
  days: CalendarDay[];
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

const PAST_FRAME = cn(FOLD_FRAME, 'mx-4 mt-3.5 md:mx-0 md:my-4');

function AllWatchedRow({ label }: { label: string }) {
  return (
    <p className={FOLD_ROW}>
      <Clock aria-hidden className="size-4.5 shrink-0 text-muted" />
      <span className="flex-1">{label}</span>
      <Check aria-hidden className="size-4.5 text-success" strokeWidth={2.6} />
    </p>
  );
}

interface PastDaysAccordionProps extends PastDaysProps {
  label: string;
}

function PastDaysAccordion({ days, isOpen, onOpenChange, label }: PastDaysAccordionProps) {
  return (
    <Fold
      label={label}
      icon={<Clock aria-hidden className="size-4.5 shrink-0 text-muted" />}
      isOpen={isOpen}
      onOpenChange={onOpenChange}
    >
      {days.map((day) => (
        <PastDaySection key={day.key} day={day} />
      ))}
    </Fold>
  );
}

export function PastDays(props: PastDaysProps) {
  const translation = useTranslation();
  const { mode } = useCalendarContext();
  const summary = summarizePast(props.days, mode);
  const label = pastLabel(summary, translation);

  return (
    <section className={PAST_FRAME}>
      {summary.kind === 'allWatched' ? (
        <AllWatchedRow label={label} />
      ) : (
        <PastDaysAccordion {...props} label={label} />
      )}
    </section>
  );
}
