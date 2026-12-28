'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@ratingo/web-core/lib';
import {
  EpisodeRow,
  currentSeason,
  episodeKey,
  hasAired,
  seasonProgress,
  unwatchedThrough,
  usePrefetchEpisodeOverview,
  type Episode,
  type Season,
} from '@/entities/episode';
import { WIDE_DESKTOP_MEDIA_QUERY } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { useMediaQuery } from '@/shared/lib';
import { ResponsiveDialog } from '@/shared/ui';
import { scrollContainerOf } from '../lib/scroll-container';
import { useSeasonNavigation, type SlideDirection } from '../model/season-navigation';
import type { EpisodesShow, EpisodesTracker } from '../model/use-episodes-tracker';
import { isSeasonComplete } from '../model/season-status';
import { isEarlierEpisode, latestVersionOf } from '../model/episode-neighbours';
import { episodeIndexIn } from '../model/reveal-next';
import { useOpenedEpisode, type OpenedEpisode } from '../model/use-opened-episode';
import { useHeaderStuck } from '../model/use-header-stuck';
import { useNextEpisodeJump } from '../model/use-next-episode-jump';
import type { RowFocus } from '../model/use-episode-list';
import { useRevealNext } from '../model/use-reveal-next';
import { useRowHint } from '../model/use-row-hint';
import { EpisodeDetail } from './episode-detail';
import { EpisodeList, type EpisodeListHandle, type Landing } from './episode-list';
import { EpisodeMenu, type EpisodeMenuTarget } from './episode-menu';
import { NextEpisodeJump } from './next-episode-jump';
import { PickBanner } from './pick-banner';
import { RowHint } from './row-hint';
import { SeasonSummary } from './season-summary';
import { SheetFooter } from './sheet-footer';
import { SheetHeading, type MenuAction } from './sheet-heading';
import { SeasonTiles } from './season-tiles';

export interface EpisodesSheetProps {
  show: EpisodesShow & { title: string; slug: string };
  tracker: EpisodesTracker;
  isOpen: boolean;
  isPicking: boolean;
  initialSeason?: number;
  onOpenChange: (isOpen: boolean) => void;
  onPickingChange: (isPicking: boolean) => void;
  onNotStarted?: () => void;
}

function scrollToSeasonStart(header: HTMLElement): void {
  const scroller = scrollContainerOf(header);
  if (scroller && scroller.scrollTop > 0) scroller.scrollTo({ top: 0 });
}

const SLIDE_IN: Record<SlideDirection, string> = {
  forward: 'motion-safe:animate-season-forward',
  back: 'motion-safe:animate-season-back',
};

const SCREEN_IN: Record<SlideDirection, string> = {
  forward: 'motion-safe:animate-screen-forward',
  back: 'motion-safe:animate-screen-back',
};

type SheetBodyProps = Pick<
  EpisodesSheetProps,
  'show' | 'tracker' | 'isPicking' | 'initialSeason' | 'onPickingChange' | 'onNotStarted'
> & { opened: OpenedEpisode; canSplit: boolean; onClose: () => void };

function SheetBody({
  show,
  tracker,
  isPicking,
  initialSeason,
  onPickingChange,
  onNotStarted,
  opened,
  canSplit,
  onClose,
}: SheetBodyProps) {
  const [pickTarget, setPickTarget] = useState<Episode>();
  const [menuTarget, setMenuTarget] = useState<EpisodeMenuTarget>();
  const rowHint = useRowHint();
  const { watched, now } = tracker;
  const isComplete = useCallback(
    (candidate: Season) => isSeasonComplete(candidate, watched, now),
    [watched, now],
  );
  const navigation = useSeasonNavigation({
    seasons: show.seasons,
    initial: () =>
      initialSeason ?? currentSeason(show.seasons, tracker.summary, watched, now).number,
    now,
    isComplete,
  });
  const latestTracker = useRef(tracker);
  useLayoutEffect(() => {
    latestTracker.current = tracker;
  });
  const toggleEpisode = useCallback(
    (episode: Episode, isWatched: boolean) => latestTracker.current.toggle(episode, isWatched),
    [],
  );
  const showMenu = useCallback(
    (episode: Episode, anchor: Element) => setMenuTarget({ episode, anchor }),
    [],
  );
  const { season, direction } = navigation;
  const headerRef = useRef<HTMLDivElement>(null);
  const isHeaderStuck = useHeaderStuck(
    headerRef,
    `${canSplit ? 'split' : 'single'}:${opened.episode ? 'detail' : 'list'}`,
  );

  const prefetchOverview = usePrefetchEpisodeOverview(show.slug);
  const { episode: openedEpisode, open, close, returned } = opened;
  const listHandle = useRef<EpisodeListHandle>(null);
  const revealRow = useCallback((index: number) => listHandle.current?.reveal(index) ?? false, []);
  const nextEpisode = tracker.isResolving ? undefined : tracker.summary.next;
  const nextIndex = episodeIndexIn(season, nextEpisode);
  useRevealNext({
    headerRef,
    targetIndex: nextIndex,
    seasonNumber: season.number,
    reveal: revealRow,
  });
  const [pinned, setPinned] = useState<Landing>();
  const settleLanding = useCallback(() => {
    setPinned(undefined);
    returned();
  }, [returned]);
  const jumpToNext = useNextEpisodeJump({
    shownSeason: season.number,
    next: nextEpisode,
    nextIndex,
    isPicking,
    revealInList: (index) => listHandle.current?.reveal(index, { focus: 'mark' }),
    selectSeason: navigation.select,
    onLanded: settleLanding,
  });
  const { takeLanding } = jumpToNext;
  useEffect(() => {
    if (takeLanding()) return;
    if (direction && headerRef.current) scrollToSeasonStart(headerRef.current);
  }, [season.number, direction, takeLanding]);
  const openedKey = openedEpisode ? episodeKey(openedEpisode) : undefined;
  const [screenMotion, setScreenMotion] = useState<SlideDirection>();
  const listSeason = useRef({
    season,
    number: season.number,
    select: navigation.select,
    canSplit,
    opened: openedEpisode,
  });
  useLayoutEffect(() => {
    listSeason.current = {
      season,
      number: season.number,
      select: navigation.select,
      canSplit,
      opened: openedEpisode,
    };
  });
  const openedFrom = useRef<Landing>(undefined);
  const spotOnScreen = useCallback((episode: Episode, focus?: RowFocus): Landing | undefined => {
    const index = episodeIndexIn(listSeason.current.season, episode);
    const offset = index === undefined ? undefined : listHandle.current?.offsetOnScreen(index);
    return offset === undefined ? undefined : { episode, offset, focus };
  }, []);
  const openEpisode = useCallback(
    (episode: Episode) => {
      const current = listSeason.current;
      if (!current.opened) {
        openedFrom.current = spotOnScreen(episode, 'open');
        if (current.canSplit) setPinned(spotOnScreen(episode));
      }
      if (current.canSplit && episode.seasonNumber !== current.number) {
        current.select(episode.seasonNumber);
      }
      const isStepBack = current.opened !== undefined && isEarlierEpisode(episode, current.opened);
      setScreenMotion(isStepBack ? 'back' : 'forward');
      open(episode);
    },
    [open, spotOnScreen],
  );
  const backToSeason = () => {
    const from = openedFrom.current;
    openedFrom.current = undefined;
    const isSameEpisode = from !== undefined && from.episode === openedEpisode;
    if (isSameEpisode) setPinned(from);
    else if (canSplit && openedEpisode) setPinned(spotOnScreen(openedEpisode, 'open'));
    if (openedEpisode && openedEpisode.seasonNumber !== season.number) {
      navigation.select(openedEpisode.seasonNumber);
    }
    setScreenMotion('back');
    close();
  };
  const screenIn = canSplit || !screenMotion ? undefined : SCREEN_IN[screenMotion];
  const returnLanding = opened.returnTo
    ? { episode: opened.returnTo, focus: 'open' as const }
    : undefined;
  const jumpLanding = jumpToNext.landOn
    ? { episode: jumpToNext.landOn, focus: 'mark' as const }
    : undefined;

  const picked = new Set(
    isPicking && pickTarget
      ? unwatchedThrough(show.seasons, pickTarget, tracker.watched, tracker.now)
      : [],
  );

  const togglePickTarget = useCallback(
    (episode: Episode) =>
      setPickTarget((current) => (current?.id === episode.id ? undefined : episode)),
    [],
  );

  const setPicking = (next: boolean) => {
    setPickTarget(undefined);
    if (next) close();
    onPickingChange(next);
  };

  const runMenuAction = (action: MenuAction) => {
    if (action === 'pick') setPicking(true);
    if (action === 'catchUp') tracker.catchUp();
    if (action === 'reset') tracker.resetSeason(season);
    if (action === 'resetAll') tracker.resetAll();
  };

  const seasonWatched = seasonProgress(season, tracker.watched, tracker.now).watched;
  const disabledActions = [
    ...(tracker.summary.watched >= tracker.summary.aired ? ['catchUp' as const] : []),
    ...(seasonWatched === 0 ? ['reset' as const] : []),
    ...(tracker.watched.size === 0 ? ['resetAll' as const] : []),
  ];

  const confirmPick = () => {
    if (pickTarget) tracker.markThrough(pickTarget);
    setPicking(false);
  };

  const detail = openedEpisode ? (
    <EpisodeDetail
      layout={canSplit ? 'pane' : 'page'}
      show={show}
      episode={latestVersionOf(show.seasons, openedEpisode)}
      tracker={tracker}
      onOpen={openEpisode}
      onBack={backToSeason}
      onClose={onClose}
    />
  ) : null;

  if (detail && !isPicking && !canSplit) {
    return (
      <div className="-mx-4 overflow-x-clip px-4">
        <div key={openedKey} className={screenIn}>
          {detail}
        </div>
      </div>
    );
  }

  const list = (
    <div className={cn('min-w-0', !openedEpisode && screenMotion === 'back' && screenIn)}>
      {isPicking ? (
        <PickBanner onCancel={onNotStarted ? onClose : () => setPicking(false)} />
      ) : null}
      <div className="flex flex-col">
        <div
          ref={headerRef}
          className={cn(
            'sticky top-0 z-10 flex flex-col gap-3 border-b bg-overlay pb-3 transition-colors duration-200 before:absolute before:inset-x-0 before:bottom-full before:h-3 before:bg-overlay motion-reduce:transition-none',
            detail ? '-mr-5 pr-5' : '-mx-5 px-5',
            isHeaderStuck ? 'border-separator' : 'border-transparent',
          )}
        >
          <SheetHeading
            title={show.title}
            tracker={tracker}
            disabledActions={disabledActions}
            onMenuAction={runMenuAction}
            onClose={onClose}
          />
          <SeasonTiles
            seasons={show.seasons}
            selected={season.number}
            onSelect={navigation.select}
            tracker={tracker}
          />
        </div>
        <div className="isolate -mx-4 overflow-x-clip px-4">
          <div
            key={season.number}
            className={cn('flex flex-col gap-3', direction && SLIDE_IN[direction])}
          >
            <SeasonSummary
              season={season}
              tracker={tracker}
              onMarkSeason={() => tracker.markSeason(season)}
            />
            <EpisodeList
              ref={listHandle}
              season={season}
              headerRef={headerRef}
              landOn={jumpLanding ?? pinned ?? returnLanding}
              onLanded={jumpToNext.landed}
              nextIndex={nextIndex}
              onNextPlacement={jumpToNext.setPlacement}
              renderRow={(episode, slot) => (
                <EpisodeRow
                  key={episodeKey(episode)}
                  {...slot}
                  episode={episode}
                  isAired={hasAired(episode, tracker.now)}
                  isNext={
                    !isPicking &&
                    episode.id !== undefined &&
                    episode.id === tracker.summary.next?.id
                  }
                  isWatched={episode.id !== undefined && tracker.watched.has(episode.id)}
                  isPicked={episode.id !== undefined && picked.has(episode.id)}
                  isOpened={canSplit && openedKey === episodeKey(episode)}
                  onWatchedChange={toggleEpisode}
                  onPick={isPicking ? togglePickTarget : undefined}
                  onOpen={openEpisode}
                  onOpenIntent={prefetchOverview}
                  onMenu={showMenu}
                />
              )}
            />
          </div>
        </div>
      </div>
      <EpisodeMenu
        target={menuTarget}
        tracker={tracker}
        onOpen={openEpisode}
        onClose={() => setMenuTarget(undefined)}
      />
      <div className="sticky bottom-0 z-20 h-0">
        <div className="absolute inset-x-0 bottom-[calc(var(--safe-bottom)+0.75rem)]">
          {nextEpisode && jumpToNext.direction ? (
            <NextEpisodeJump
              episode={nextEpisode}
              direction={jumpToNext.direction}
              onJump={jumpToNext.jump}
            />
          ) : null}
          {rowHint.isVisible && !isPicking && !tracker.notice ? (
            <RowHint onDismiss={rowHint.dismiss} />
          ) : null}
          <SheetFooter
            show={show}
            season={season}
            tracker={tracker}
            isPicking={isPicking}
            pickTarget={pickTarget}
            onStartPicking={() => setPicking(true)}
            onConfirmPick={confirmPick}
            onNotStarted={onNotStarted}
          />
        </div>
      </div>
    </div>
  );

  if (!detail || isPicking) return list;

  return (
    <div className="grid grid-cols-[minmax(0,30rem)_minmax(0,1fr)] gap-6">
      <div className="sticky top-0 max-h-[calc(100dvh-3rem)] self-start overflow-y-auto">
        {detail}
      </div>
      {list}
    </div>
  );
}

export function EpisodesSheet({
  show,
  tracker,
  isOpen,
  isPicking,
  initialSeason,
  onOpenChange,
  onPickingChange,
  onNotStarted,
}: EpisodesSheetProps) {
  const { dict } = useTranslation();
  const opened = useOpenedEpisode();
  const isWideScreen = useMediaQuery(WIDE_DESKTOP_MEDIA_QUERY);
  const isSplit = isWideScreen && opened.episode !== undefined && !isPicking;
  const changeOpen = (next: boolean) => {
    if (!next) opened.dismiss();
    onOpenChange(next);
  };

  return (
    <ResponsiveDialog
      isOpen={isOpen}
      onOpenChange={changeOpen}
      title={dict.episodes.title}
      isHeaderless
      isWide={isSplit}
      size="full"
      desktop="side"
    >
      <SheetBody
        show={show}
        tracker={tracker}
        isPicking={isPicking}
        initialSeason={initialSeason}
        onPickingChange={onPickingChange}
        onNotStarted={onNotStarted}
        opened={opened}
        canSplit={isWideScreen}
        onClose={() => changeOpen(false)}
      />
    </ResponsiveDialog>
  );
}
