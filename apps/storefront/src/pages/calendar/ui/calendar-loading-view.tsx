'use client';

import { useRouter } from 'next/navigation';
import { useRef } from 'react';
import type { CalendarMediaType } from '@/shared/api';
import { StatusBarBackdrop } from '@/shared/ui';
import type { DateKey } from '../model/calendar-dates';
import { calendarHref } from '../model/calendar-query';
import { useCalendarMode } from '../model/use-calendar-mode';
import { useUrlLocation } from '../model/use-calendar-location';
import { useClientToday } from '../model/use-client-today';
import { CalendarHeader } from './calendar-header';
import { CALENDAR_LIST, CALENDAR_ROOT } from './calendar-layout';
import { CalendarListSkeleton } from './calendar-skeleton';
import { WeekBar } from './week-bar';

const NO_PERSONAL_RANGE = { isError: false };

function ignore() {}

function keepWeek() {
  return false;
}

interface CalendarLoadingViewProps {
  today: DateKey;
  label: string;
}

export function CalendarLoadingView({ today: serverToday, label }: CalendarLoadingViewProps) {
  const today = useClientToday(serverToday);
  const { location } = useUrlLocation(today);
  const router = useRouter();
  const list = useRef<HTMLDivElement>(null);
  const mode = useCalendarMode({
    requested: location.mode,
    personalized: NO_PERSONAL_RANGE,
    type: location.type,
  });

  const typeHref = (type: CalendarMediaType) =>
    calendarHref({ ...location, type, mode: undefined }, today);

  return (
    <div className={CALENDAR_ROOT}>
      <StatusBarBackdrop />
      <CalendarHeader
        type={location.type}
        typeHref={typeHref}
        onTypeChange={(type) => router.push(typeHref(type))}
        mode={mode}
        onModeChange={ignore}
      />
      <WeekBar
        weekStart={location.weekStart}
        today={today}
        list={list}
        tryStep={keepWeek}
        type={location.type}
        mode={mode}
        onModeChange={ignore}
        onThisWeek={ignore}
        onDayPick={ignore}
      />
      <div ref={list} aria-busy className={CALENDAR_LIST}>
        <CalendarListSkeleton label={label} type={location.type} />
      </div>
    </div>
  );
}
