'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { Library } from 'lucide-react';
import { pluralize } from '@ratingo/web-core/lib';
import { UP_NEXT_EXPECTED_CLASS, rememberUpNext, useUpNext } from '@/entities/episode';
import { libraryListRoute } from '@/entities/library';
import type { UpNextItem } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import { track, useClientNow } from '@/shared/lib';
import { Rail, RailItem, RailPager, SectionHeader } from '@/shared/ui';
import { countNew, idOf } from '../model/up-next-cards';
import { useUpNextCards } from '../model/use-up-next-cards';
import { ENTERING_MOTION, UpNextCard } from './up-next-card';
import { preloadEpisodesSheet } from '@/widgets/episodes-sheet';
import { UpNextEpisodesSheet, type SheetShow } from './up-next-episodes-sheet';
import { upNextMenu } from './up-next-menu';
import { RailEndTile } from './rail-end-tile';
import { UpNextSkeleton } from './up-next-skeleton';

const EAGER_POSTERS = 2;
const ENTER_STAGGER_MS = 60;
const ENTER_MS = 300;
const SECTION_ID = 'up-next';

export const UP_NEXT_SLOT = 'hidden [.up-next-expected_&]:flex';

function useRememberedHint(served: readonly UpNextItem[] | undefined) {
  const hasShows = served === undefined ? undefined : served.length > 0;

  useEffect(() => {
    if (hasShows !== undefined) rememberUpNext(hasShows);
  }, [hasShows]);
}

function useFirstAppearance(cardCount: number): boolean {
  const [isEntering, setIsEntering] = useState(true);
  const [enterMs] = useState(() => ENTER_MS + cardCount * ENTER_STAGGER_MS);

  useEffect(() => {
    const timer = setTimeout(() => setIsEntering(false), enterMs);
    return () => clearTimeout(timer);
  }, [enterMs]);

  return isEntering;
}

interface UpNextHeaderProps {
  newCount: number;
  scroller: RefObject<HTMLDivElement | null>;
}

function UpNextHeader({ newCount, scroller }: UpNextHeaderProps) {
  const { dict, locale } = useTranslation();
  const copy = dict.home.upNext;

  return (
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
      trailing={<RailPager scrollerRef={scroller} />}
    />
  );
}

interface MoreShowsTileProps {
  count: number;
  enterDelayMs?: number;
}

function MoreShowsTile({ count, enterDelayMs }: MoreShowsTileProps) {
  const { dict, locale } = useTranslation();
  const copy = dict.home.upNext;
  const say = (forms: typeof copy.moreShows) =>
    interpolate(pluralize(count, forms, locale), { count });

  return (
    <RailItem
      className={enterDelayMs === undefined ? undefined : ENTERING_MOTION}
      style={enterDelayMs === undefined ? undefined : { animationDelay: `${enterDelayMs}ms` }}
    >
      <RailEndTile
        href={libraryListRoute('watching')}
        icon={Library}
        size="card"
        label={say(copy.moreShows)}
        ariaLabel={say(copy.moreShowsLabel)}
        onOpen={() => track('up_next_more', { remaining: count })}
      />
    </RailItem>
  );
}

interface UpNextRailProps {
  served: readonly UpNextItem[];
  total: number;
}

function UpNextRail({ served, total }: UpNextRailProps) {
  const { dict } = useTranslation();
  const now = useClientNow();
  const scroller = useRef<HTMLDivElement>(null);
  const [sheetShow, setSheetShow] = useState<SheetShow>();
  const { cards, check, shelve, stopRewatch, rate, release, settle } = useUpNextCards(served);
  const isEntering = useFirstAppearance(cards.length);
  const [wasReserved] = useState(() =>
    document.documentElement.classList.contains(UP_NEXT_EXPECTED_CLASS),
  );

  const sheet = sheetShow ? (
    <UpNextEpisodesSheet show={sheetShow} onClose={() => setSheetShow(undefined)} />
  ) : null;
  if (cards.length === 0) return sheet;

  return (
    <section
      aria-labelledby={SECTION_ID}
      className="relative flex flex-col gap-2"
      onPointerEnter={preloadEpisodesSheet}
      onFocus={preloadEpisodesSheet}
    >
      <UpNextHeader newCount={countNew(cards)} scroller={scroller} />
      <Rail label={dict.home.upNext.title} itemSize="agenda" scrollerRef={scroller}>
        {cards.map((card, index) => {
          const { item } = card;
          const show = item.mediaSummary;
          return (
            <UpNextCard
              key={idOf(item)}
              card={card}
              now={now}
              isEager={index < EAGER_POSTERS}
              menu={upNextMenu(item, dict, {
                markSeveral: () => {
                  preloadEpisodesSheet();
                  setSheetShow({
                    mediaItemId: show.id,
                    slug: show.slug,
                    title: show.title,
                    season: item.episode.season,
                  });
                },
                shelve: (shelf) => shelve(item, index, shelf),
                stopRewatch: () => stopRewatch(item, index),
              })}
              onCheck={() => check(item, index)}
              onRate={(rating) => rate(item, index, rating)}
              onRelease={release}
              onSettle={settle}
              enterDelayMs={isEntering ? index * ENTER_STAGGER_MS : undefined}
              onOpen={() => track('up_next_open', { position: index + 1 })}
            />
          );
        })}
        {total > served.length ? (
          <MoreShowsTile
            count={total - served.length}
            enterDelayMs={isEntering ? cards.length * ENTER_STAGGER_MS : undefined}
          />
        ) : null}
      </Rail>
      {isEntering && wasReserved ? (
        <UpNextSkeleton className="pointer-events-none absolute inset-0 flex animate-skeleton-out" />
      ) : null}
      {sheet}
    </section>
  );
}

export function UpNextSection() {
  const { data, isSignedIn, isResolvingUser, isPending } = useUpNext();
  const served = data?.data;
  useRememberedHint(served);

  if (isResolvingUser || (isSignedIn && isPending)) {
    return <UpNextSkeleton className={UP_NEXT_SLOT} />;
  }
  if (!data) return null;
  return <UpNextRail served={data.data} total={data.total} />;
}
