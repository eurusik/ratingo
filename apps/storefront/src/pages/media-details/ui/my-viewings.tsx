'use client';

import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useMediaState, useViewings } from '@/entities/library';
import type { MediaType, Viewing } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import {
  dismissUndoToasts,
  formatCalendarDate,
  localDayKey,
  preloadWhenIdle,
  useClientNow,
  useCloseOnHide,
} from '@/shared/lib';
import { GrowingSlot } from '@/shared/ui';
import type { ActionMedia } from '../model/action-media';
import { useTitleStatus } from '../model/use-title-status';
import { useViewingChanges } from '../model/use-viewing-changes';
import { timeOnDay, viewingDay } from '../model/viewing-day';
import { DetailsSection } from './details-section';
import { ViewingDateDialog, preloadViewingCalendar } from './viewing-date-dialog';

const HEADING_ID = 'details-my-viewings';
const ARRIVAL_MS = 300;
const FIRST_VIEWING = 1;

type ViewedMedia = Pick<ActionMedia, 'mediaItemId' | 'type' | 'title'>;

interface ViewingRowProps {
  viewing: Viewing;
  day: string | undefined;
  isLeaving: boolean;
  isArriving: boolean;
  onOpen: () => void;
}

function ViewingRow({ viewing, day, isLeaving, isArriving, onOpen }: ViewingRowProps) {
  const { dict, locale } = useTranslation();
  const copy = dict.details.viewings;

  return (
    <li className="border-t border-separator first:border-t-0">
      <GrowingSlot
        isOpen={!isLeaving}
        className={isArriving ? 'starting:grid-rows-[0fr] starting:opacity-0' : undefined}
      >
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={onOpen}
          className="flex min-h-12 w-full touch-manipulation items-center gap-2 rounded-2xl px-2 text-start transition-colors outline-none hover:bg-default focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-focus"
        >
          <span className="flex-1 text-sm text-muted">
            {interpolate(copy.number, { number: viewing.number })}
          </span>
          {day === undefined ? (
            <span className="text-end text-sm font-semibold text-accent">{copy.setDate}</span>
          ) : (
            <span className="text-end text-sm font-semibold tabular-nums">
              {formatCalendarDate(day, locale)}
            </span>
          )}
          <ChevronRight aria-hidden className="size-4.5 text-muted" />
        </button>
      </GrowingSlot>
    </li>
  );
}

const idsOf = (viewings: readonly Viewing[]): ReadonlySet<string> =>
  new Set(viewings.map(({ id }) => id));

function useSettledIds(viewings: readonly Viewing[]): ReadonlySet<string> {
  const [settledIds, setSettledIds] = useState(() => idsOf(viewings));
  useEffect(() => {
    const timer = setTimeout(() => setSettledIds(idsOf(viewings)), ARRIVAL_MS);
    return () => clearTimeout(timer);
  }, [viewings]);
  return settledIds;
}

function canRemove(type: MediaType, viewing: Viewing, viewings: readonly Viewing[]): boolean {
  return type === 'show' ? viewing.number > FIRST_VIEWING : viewings.length > 1;
}

function ViewingRows({ media, viewings }: { media: ViewedMedia; viewings: readonly Viewing[] }) {
  const now = useClientNow();
  const { pending, changeDate, remove } = useViewingChanges(media.mediaItemId);
  const settledIds = useSettledIds(viewings);
  const [opened, setOpened] = useState<{ viewing: Viewing; day: string }>();
  const [isOpen, setIsOpen] = useState(false);
  useCloseOnHide(setIsOpen);
  useEffect(() => preloadWhenIdle(preloadViewingCalendar), []);

  const shownDay = (viewing: Viewing): string | undefined => {
    if (pending?.kind === 'date' && pending.viewing.id === viewing.id) {
      return viewingDay(pending.watchedAt);
    }
    return viewing.dateKnown ? viewingDay(viewing.watchedAt) : undefined;
  };
  const open = (viewing: Viewing) => {
    dismissUndoToasts();
    setOpened({ viewing, day: shownDay(viewing) ?? viewingDay(viewing.watchedAt) });
    setIsOpen(true);
  };
  const save = () => {
    setIsOpen(false);
    if (!opened || opened.day === shownDay(opened.viewing)) return;
    changeDate(opened.viewing, timeOnDay(opened.day, Date.now()));
  };
  const removeOpened = () => {
    setIsOpen(false);
    if (opened) remove(opened.viewing);
  };

  return (
    <>
      <ul className="rounded-3xl bg-surface px-1.5 py-1">
        {viewings.map((viewing) => (
          <ViewingRow
            key={viewing.id}
            viewing={viewing}
            day={shownDay(viewing)}
            isLeaving={pending?.kind === 'remove' && pending.viewing.id === viewing.id}
            isArriving={!settledIds.has(viewing.id)}
            onOpen={() => open(viewing)}
          />
        ))}
      </ul>
      {opened ? (
        <ViewingDateDialog
          title={media.title}
          number={opened.viewing.number}
          day={opened.day}
          today={localDayKey(new Date(now))}
          isOpen={isOpen}
          onOpenChange={setIsOpen}
          onDayChange={(day) => setOpened({ viewing: opened.viewing, day })}
          onSave={save}
          onRemove={canRemove(media.type, opened.viewing, viewings) ? removeOpened : undefined}
        />
      ) : null}
    </>
  );
}

function useCanHaveViewings(media: ViewedMedia): boolean {
  const isWatched = useTitleStatus(media) === 'watched';
  const { mediaState } = useMediaState(media.mediaItemId);
  return media.type === 'show' ? mediaState !== null : isWatched;
}

export function MyViewings({ media }: { media: ViewedMedia }) {
  const { dict } = useTranslation();
  const canHaveViewings = useCanHaveViewings(media);
  const viewings = useViewings(media.mediaItemId, canHaveViewings);
  const hasViewings = viewings !== undefined && viewings.length > 0;

  return (
    <GrowingSlot isOpen={canHaveViewings && hasViewings}>
      {hasViewings ? (
        <div className="pt-7 md:pt-12">
          <DetailsSection id={HEADING_ID} title={dict.details.viewings.title}>
            <ViewingRows media={media} viewings={viewings} />
          </DetailsSection>
        </div>
      ) : null}
    </GrowingSlot>
  );
}
