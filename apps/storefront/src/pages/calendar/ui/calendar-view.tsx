'use client';

import { useCallback, useMemo, useRef, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from '@/shared/i18n';
import { useClientNow } from '@/shared/lib';
import { SwitchedReveal, StatusBarBackdrop } from '@/shared/ui';
import { useRememberedFlag } from '../lib/remembered-flag';
import { dayAnchor } from '../lib/day-anchor';
import { revealSection } from '../lib/reveal-section';
import { useCalendarNavigation } from '../lib/use-calendar-navigation';
import { usePageMarker } from '../lib/use-page-marker';
import type { DateKey } from '../model/calendar-dates';
import { calendarHref } from '../model/calendar-query';
import { useCalendarLocation } from '../model/use-calendar-location';
import { useClientToday } from '../model/use-client-today';
import { useCalendarWeek, type CalendarWeek } from '../model/use-calendar-week';
import { useStartWatching } from '../model/use-start-watching';
import { countKindFor } from '../model/week-layout';
import { CalendarDaySection } from './calendar-day';
import { CalendarProvider } from './calendar-context';
import { CalendarHeader } from './calendar-header';
import { CALENDAR_LIST, CALENDAR_ROOT, NOTICE_AREA } from './calendar-layout';
import {
  CalendarError,
  EmptyWeekNote,
  GuestPrompt,
  NoOwnReleasesPrompt,
  PremiereFreeWeekNote,
  RestWeekNote,
} from './calendar-notices';
import { CalendarListSkeleton } from './calendar-skeleton';
import { PastDays } from './past-days';
import { WeekBar } from './week-bar';
import './calendar-page.css';

interface NoticeActions {
  onShowAll: () => void;
  onNextWeek: () => void;
  onPremiereWeek: (day: DateKey) => void;
  onEpisodeWeek: (day: DateKey) => void;
}

function weekNotice(
  week: CalendarWeek,
  { onShowAll, onNextWeek, onPremiereWeek, onEpisodeWeek }: NoticeActions,
): ReactNode {
  if (week.isGuestInMine) return <GuestPrompt type={week.type} onShowAll={onShowAll} />;
  if (!week.layout && week.active.isError) {
    return (
      <CalendarError
        onRetry={() => void week.active.refetch()}
        isRetrying={week.active.isFetching}
      />
    );
  }
  if (!week.layout || week.isFindingNextEpisode) return null;
  if (week.isResting) {
    return (
      <RestWeekNote upcoming={week.nextEpisode} onJump={onEpisodeWeek} onNextWeek={onNextWeek} />
    );
  }
  if (week.isPremiereFree && week.isEmptyWeek) {
    return <PremiereFreeWeekNote upcoming={week.nextPremiere} onJump={onPremiereWeek} />;
  }
  if (!week.isEmptyWeek) return null;
  return week.mode === 'mine' ? (
    <NoOwnReleasesPrompt type={week.type} onShowAll={onShowAll} />
  ) : (
    <EmptyWeekNote type={week.type} />
  );
}

interface CalendarBodyProps {
  week: CalendarWeek;
  today: DateKey;
  isPastOpen: boolean;
  onPastOpenChange: (isOpen: boolean) => void;
  onShowAll: () => void;
  onNextWeek: () => void;
  onPremiereWeek: (day: DateKey) => void;
  onEpisodeWeek: (day: DateKey) => void;
  onStarted: () => void;
}

function CalendarBody({
  week,
  today,
  isPastOpen,
  onPastOpenChange,
  onShowAll,
  onNextWeek,
  onPremiereWeek,
  onEpisodeWeek,
  onStarted,
}: CalendarBodyProps) {
  const { dict } = useTranslation();
  const now = useClientNow();
  const { start, pendingShowId } = useStartWatching(onStarted);
  const { mode, layout, viewer } = week;
  const context = useMemo(
    () => (mode ? { mode, now, viewer, start, pendingShowId } : undefined),
    [mode, now, viewer, start, pendingShowId],
  );

  const notice = weekNotice(week, { onShowAll, onNextWeek, onPremiereWeek, onEpisodeWeek });
  if (notice) return <SwitchedReveal className={NOTICE_AREA}>{notice}</SwitchedReveal>;
  if (!layout || !context || week.isFindingNextEpisode) {
    return <CalendarListSkeleton label={dict.common.loading} type={week.type} />;
  }

  return (
    <CalendarProvider value={context}>
      <SwitchedReveal className="flex flex-1 flex-col">
        {layout.past.length > 0 ? (
          <PastDays days={layout.past} isOpen={isPastOpen} onOpenChange={onPastOpenChange} />
        ) : null}
        {layout.upcoming.map((day) => (
          <CalendarDaySection
            key={day.key}
            day={day}
            today={today}
            kind={countKindFor(week.type, mode)}
          />
        ))}
        {week.isPremiereFree ? (
          <div className={NOTICE_AREA}>
            <PremiereFreeWeekNote
              upcoming={week.nextPremiere}
              isRestOfWeek
              onJump={onPremiereWeek}
            />
          </div>
        ) : null}
      </SwitchedReveal>
    </CalendarProvider>
  );
}

const PAST_DAYS_OPEN_BY_DEFAULT = true;

function pastDaysFlagKey(weekStart: DateKey): string {
  return `${weekStart}:past-days`;
}

export function CalendarView({ today: serverToday }: { today: DateKey }) {
  const today = useClientToday(serverToday);
  usePageMarker('data-calendar-page');
  const list = useRef<HTMLDivElement>(null);
  const [location, setLocation] = useCalendarLocation(today);
  const { weekStart } = location;
  const [isPastOpen, setPastOpen] = useRememberedFlag(
    pastDaysFlagKey(weekStart),
    PAST_DAYS_OPEN_BY_DEFAULT,
  );
  const week = useCalendarWeek({ location, today });
  const pastDays = week.layout?.past;
  const pastKeys = useMemo(() => new Set(pastDays?.map((day) => day.key)), [pastDays]);

  const navigation = useCalendarNavigation({
    location,
    resolvedMode: week.mode,
    today,
    list,
    setLocation,
  });

  const pickDay = useCallback(
    (key: DateKey) => {
      if (pastKeys.has(key)) flushSync(() => setPastOpen(true));
      revealSection(dayAnchor(key));
    },
    [pastKeys, setPastOpen],
  );

  return (
    <div data-calendar-root className={CALENDAR_ROOT}>
      <StatusBarBackdrop />
      <CalendarHeader
        type={location.type}
        typeHref={(type) => calendarHref({ ...location, type, mode: undefined }, today)}
        onTypeChange={navigation.changeType}
        mode={week.mode}
        onModeChange={navigation.changeMode}
      />
      <WeekBar
        weekStart={weekStart}
        today={today}
        stripWeeks={week.stripWeeks}
        list={list}
        tryStep={navigation.tryStep}
        type={location.type}
        mode={week.mode}
        onModeChange={navigation.changeMode}
        onThisWeek={navigation.goToThisWeek}
        onDayPick={pickDay}
      />
      <div ref={list} aria-busy={week.active.isFetching} className={CALENDAR_LIST}>
        <CalendarBody
          week={week}
          today={today}
          isPastOpen={isPastOpen}
          onPastOpenChange={setPastOpen}
          onShowAll={() => navigation.changeMode('all')}
          onNextWeek={navigation.goToNextWeek}
          onPremiereWeek={(day) => navigation.goToWeekOf(day, 'next_premiere')}
          onEpisodeWeek={(day) => navigation.goToWeekOf(day, 'next_episode')}
          onStarted={navigation.keepResolvedMode}
        />
      </div>
    </div>
  );
}
