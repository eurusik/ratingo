'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import Link from 'next/link';
import { ExternalLink, ListChecks, Pause, X } from 'lucide-react';
import { pluralize } from '@ratingo/web-core/lib';
import { episodeCode, rememberUpNext, useUpNext } from '@/entities/episode';
import { libraryListRoute } from '@/entities/library';
import { useMarkEpisode, type EpisodeMark, type MarkedToast } from '@/features/mark-episode';
import { useShelveShow, type Shelf } from '@/features/shelve-show';
import { mediaRoute, SERVICE_TIME_ZONE } from '@/shared/config';
import type { UpNextItem } from '@/shared/api';
import { interpolate, useTranslation, type Dictionary } from '@/shared/i18n';
import { track, useClientNow } from '@/shared/lib';
import { Rail, RailPager, SectionHeader, type RowMenu } from '@/shared/ui';
import {
  cardStatesReducer,
  countNew,
  idOf,
  outcomeOf,
  shownCards,
  type CardAction,
  type ShownCard,
} from '../model/up-next-cards';
import { useRateShow } from '../model/use-rate-show';
import { UpNextCard } from './up-next-card';
import { UpNextEpisodesSheet, preloadUpNextSheet, type SheetShow } from './up-next-episodes-sheet';
import { UpNextSkeleton } from './up-next-skeleton';

const LOCK_MS = 1200;
const EAGER_POSTERS = 2;
const SECTION_ID = 'up-next';

export const UP_NEXT_SLOT = 'hidden [.up-next-expected_&]:flex';

function shortDate(isoDate: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    timeZone: SERVICE_TIME_ZONE,
  }).format(new Date(isoDate));
}

function markedToastFor(
  item: UpNextItem,
  dict: Dictionary,
  locale: string,
): MarkedToast | undefined {
  const copy = dict.home.upNext;
  const title = item.mediaSummary.title;
  const outcome = outcomeOf(item);
  if (outcome === 'caughtUp') {
    const message = item.nextAirDate
      ? interpolate(copy.caughtUpToast, { title, date: shortDate(item.nextAirDate, locale) })
      : interpolate(copy.caughtUpToastNoDate, { title });
    return { message };
  }
  if (outcome === 'next') return undefined;
  return { message: interpolate(copy.seasonDoneToast, { season: item.episode.season, title }) };
}

function useRememberedHint(served: readonly UpNextItem[] | undefined) {
  const hasShows = served === undefined ? undefined : served.length > 0;

  useEffect(() => {
    if (hasShows !== undefined) rememberUpNext(hasShows);
  }, [hasShows]);
}

interface UpNextRailProps {
  served: readonly UpNextItem[];
}

function UpNextRail({ served }: UpNextRailProps) {
  const { dict, locale } = useTranslation();
  const copy = dict.home.upNext;
  const now = useClientNow();
  const scroller = useRef<HTMLDivElement>(null);
  const [states, dispatch] = useReducer(cardStatesReducer, {});
  const [sheetShow, setSheetShow] = useState<SheetShow>();
  const cards = useMemo(() => shownCards(served, states), [served, states]);
  const servedRef = useRef(served);
  const rateShow = useRateShow();

  useLayoutEffect(() => {
    servedRef.current = served;
  });

  const restore = useCallback(
    (mediaItemId: string) => dispatch({ type: 'restore', mediaItemId }),
    [],
  );

  const markedToast = useCallback(
    (mark: EpisodeMark) => {
      const item = servedRef.current.find((candidate) => idOf(candidate) === mark.show.mediaItemId);
      return item ? markedToastFor(item, dict, locale) : undefined;
    },
    [dict, locale],
  );
  const onMarkUndo = useCallback(
    (mark: EpisodeMark) => {
      track('up_next_undo', {});
      restore(mark.show.mediaItemId);
    },
    [restore],
  );
  const retryRef = useRef<(mark: EpisodeMark) => void>(() => undefined);
  const onMarkRetry = useCallback((mark: EpisodeMark) => retryRef.current(mark), []);
  const markEpisode = useMarkEpisode({ markedToast, onUndo: onMarkUndo, onRetry: onMarkRetry });
  const shelveShow = useShelveShow();

  const act = useCallback((action: CardAction) => dispatch(action), []);

  const check = (item: UpNextItem, index: number) => {
    const mediaItemId = idOf(item);
    act({ type: 'lock', item, index });
    setTimeout(() => act({ type: 'lockTimeUp', mediaItemId }), LOCK_MS);
    track('up_next_mark', {
      is_new: item.isNew,
      remaining: item.remainingAired,
      outcome: outcomeOf(item),
    });
    markEpisode({
      show: { mediaItemId, title: item.mediaSummary.title },
      episodeId: item.episode.id,
      code: episodeCode({ seasonNumber: item.episode.season, number: item.episode.episode }, dict),
    });
  };

  useLayoutEffect(() => {
    retryRef.current = (mark) => {
      const index = cards.findIndex(({ item }) => item.episode.id === mark.episodeId);
      const card = cards[index];
      if (card && card.state === undefined) check(card.item, index);
    };
  });

  const shelve = (item: UpNextItem, index: number, shelf: Shelf) => {
    const { id, title, type } = item.mediaSummary;
    act({ type: 'collapse', item, index });
    shelveShow({ mediaItemId: id, title, type }, shelf, {
      onUndo: () => restore(id),
      onFailed: () => restore(id),
    });
  };

  const menuFor = (item: UpNextItem, index: number): RowMenu => {
    const show = item.mediaSummary;
    return {
      label: interpolate(copy.more, { title: show.title }),
      items: [
        {
          id: 'mark-several',
          label: copy.markSeveral,
          icon: ListChecks,
          onAction: () =>
            setSheetShow({
              mediaItemId: show.id,
              slug: show.slug,
              title: show.title,
              season: item.episode.season,
            }),
        },
        {
          id: 'pause',
          label: copy.pause,
          icon: Pause,
          onAction: () => shelve(item, index, 'paused'),
        },
        {
          id: 'open',
          label: copy.open,
          icon: ExternalLink,
          href: mediaRoute(show.type, show.slug),
        },
      ],
      destructive: {
        id: 'drop',
        label: copy.drop,
        icon: X,
        onAction: () => shelve(item, index, 'dropped'),
      },
    };
  };

  const sheet = sheetShow ? (
    <UpNextEpisodesSheet show={sheetShow} onClose={() => setSheetShow(undefined)} />
  ) : null;

  if (cards.length === 0) return sheet;

  const newCount = countNew(cards);

  return (
    <section
      aria-labelledby={SECTION_ID}
      className="flex flex-col gap-2"
      onPointerEnter={preloadUpNextSheet}
    >
      <SectionHeader
        id={SECTION_ID}
        title={
          <>
            {copy.title}
            {newCount > 0 ? (
              <span className="ms-2 text-[15px] font-semibold text-accent tabular-nums">
                {interpolate(pluralize(newCount, copy.newCount, locale), { count: newCount })}
              </span>
            ) : null}
          </>
        }
        trailing={
          <>
            <Link
              href={libraryListRoute('watching')}
              aria-label={copy.allLabel}
              className="flex min-h-tap items-center text-sm font-semibold text-accent no-underline outline-none focus-visible:outline-2 focus-visible:outline-focus"
            >
              {copy.all}
            </Link>
            <RailPager scrollerRef={scroller} />
          </>
        }
      />
      <Rail label={copy.title} itemSize="agenda" scrollerRef={scroller}>
        {cards.map((card, index) => (
          <UpNextCardSlot
            key={idOf(card.item)}
            card={card}
            index={index}
            now={now}
            menu={menuFor(card.item, index)}
            onCheck={() => check(card.item, index)}
            onAct={act}
            onRate={(rating) => {
              const { id, title } = card.item.mediaSummary;
              void rateShow({ mediaItemId: id, title }, rating).then((isSaved) => {
                if (isSaved)
                  act({ type: 'collapse', item: card.item, index, outcome: 'seasonDoneRate' });
              });
            }}
            servedRef={servedRef}
          />
        ))}
      </Rail>
      {sheet}
    </section>
  );
}

interface UpNextCardSlotProps {
  card: ShownCard;
  index: number;
  now: number;
  menu: RowMenu;
  onCheck: () => void;
  onAct: (action: CardAction) => void;
  onRate: (rating: number) => void;
  servedRef: { readonly current: readonly UpNextItem[] };
}

function UpNextCardSlot({
  card,
  index,
  now,
  menu,
  onCheck,
  onAct,
  onRate,
  servedRef,
}: UpNextCardSlotProps) {
  const mediaItemId = idOf(card.item);
  const onRelease = useCallback(
    () => onAct({ type: 'release', mediaItemId, served: servedRef.current }),
    [mediaItemId, onAct, servedRef],
  );
  const onCollapsed = useCallback(
    () => onAct({ type: 'collapsed', mediaItemId }),
    [mediaItemId, onAct],
  );

  return (
    <UpNextCard
      card={card}
      now={now}
      menu={menu}
      isEager={index < EAGER_POSTERS}
      onCheck={onCheck}
      onRelease={onRelease}
      onCollapsed={onCollapsed}
      onRate={onRate}
      onOpen={() => track('up_next_open', { position: index + 1 })}
    />
  );
}

export function UpNextSection() {
  const { data, isSignedIn, isResolvingUser, isPending } = useUpNext();
  const served = data?.data;
  useRememberedHint(served);

  if (isResolvingUser || (isSignedIn && isPending)) {
    return <UpNextSkeleton className={UP_NEXT_SLOT} />;
  }
  if (!served) return null;
  return <UpNextRail served={served} />;
}
