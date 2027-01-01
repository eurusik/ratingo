'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import dynamic from 'next/dynamic';
import { ScrollShadow } from '@heroui/react';
import { cn, pluralize } from '@ratingo/web-core/lib';
import type { MediaType } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import {
  formatCompactCount,
  preloadWhenIdle,
  railMemoryMarker,
  restoreRememberedRailScroll,
  useCloseOnHide,
} from '@/shared/lib';
import type { TitleStills } from '@/pages/media-details/model/stills/stills';
import {
  usePrefetchTitleStills,
  useTitleStills,
} from '@/pages/media-details/model/stills/use-title-stills';
import { findStillFrame } from './still-frames';
import { STILL_SIZES, StillThumb } from './still-thumb';

const loadViewer = () => import('./still-viewer').then((module) => module.StillViewer);
const loadGrid = () => import('./stills-grid-dialog').then((module) => module.StillsGridDialog);

const StillViewer = dynamic(loadViewer, { ssr: false });
const StillsGridDialog = dynamic(loadGrid, { ssr: false });

const RAIL_MEMORY = 'stills';

interface OpenedStill {
  path: string;
  from: 'rail' | 'grid';
}

interface StillsShowcaseProps {
  type: MediaType;
  slug: string;
  title: string;
  preview: TitleStills;
  scrollerRef: RefObject<HTMLDivElement | null>;
}

export function StillsShowcase({ type, slug, title, preview, scrollerRef }: StillsShowcaseProps) {
  const { dict, locale } = useTranslation();
  const [opened, setOpened] = useState<OpenedStill | null>(null);
  const [isGridOpen, setIsGridOpen] = useState(false);
  const [wasGridOpened, setWasGridOpened] = useState(false);
  const gridList = useRef<HTMLUListElement>(null);
  const hasMore = preview.total > preview.items.length;
  const isAnythingOpen = isGridOpen || opened !== null;
  const { data, isError, isFetching, refetch } = useTitleStills(
    type,
    slug,
    hasMore && isAnythingOpen,
  );
  const prefetchStills = usePrefetchTitleStills(type, slug);
  const stills = data?.items ?? preview.items;
  const total = data?.total ?? preview.total;
  const isOnlyStill = preview.items.length === 1;
  const railSizes = isOnlyStill ? STILL_SIZES.only : STILL_SIZES.rail;
  useCloseOnHide(setIsGridOpen);
  useLayoutEffect(() => () => setOpened(null), []);
  useLayoutEffect(() => {
    if (scrollerRef.current) restoreRememberedRailScroll(scrollerRef.current, RAIL_MEMORY);
  }, [scrollerRef]);
  useEffect(
    () =>
      preloadWhenIdle(async () => {
        if (hasMore) prefetchStills();
        await Promise.all([loadViewer(), hasMore ? loadGrid() : undefined]);
      }),
    [hasMore, prefetchStills],
  );

  const openedFrom = opened?.from;
  const findFrame = useCallback(
    (path: string) =>
      findStillFrame(openedFrom === 'grid' ? gridList.current : scrollerRef.current, path),
    [openedFrom, scrollerRef],
  );
  const openGrid = () => {
    setWasGridOpened(true);
    setIsGridOpen(true);
  };

  return (
    <div className="flex flex-col gap-4">
      <ScrollShadow
        ref={scrollerRef}
        {...railMemoryMarker(RAIL_MEMORY)}
        orientation="horizontal"
        visibility="none"
        hideScrollBar
        className="-mx-4 snap-x snap-mandatory scroll-px-4 overscroll-x-contain md:mx-0 md:scroll-px-0"
      >
        <ul
          className={cn(
            'flex gap-2.5 px-4 md:w-max md:gap-4 md:px-0',
            isOnlyStill ? 'w-full' : 'w-max',
          )}
        >
          {preview.items.map((still, index) => (
            <li
              key={still.path}
              className={cn('snap-start md:w-84', isOnlyStill ? 'w-full' : 'w-70')}
            >
              <StillThumb
                still={still}
                number={index + 1}
                sizes={railSizes}
                onOpen={(path) => setOpened({ path, from: 'rail' })}
                className="w-full"
              />
            </li>
          ))}
        </ul>
      </ScrollShadow>
      {hasMore ? (
        <button
          type="button"
          onClick={openGrid}
          className="flex min-h-12 items-center justify-center self-stretch rounded-full border border-separator px-5 text-[15px] font-semibold text-foreground transition-colors hover:bg-default active:bg-default md:self-start"
        >
          {interpolate(pluralize(preview.total, dict.details.stills.allCount, locale), {
            count: formatCompactCount(locale, preview.total),
          })}
        </button>
      ) : null}
      {wasGridOpened ? (
        <StillsGridDialog
          isOpen={isGridOpen}
          onOpenChange={setIsGridOpen}
          listRef={gridList}
          stills={stills}
          pendingCount={total - stills.length}
          hasFailed={isError}
          isRetrying={isFetching}
          onRetry={() => void refetch()}
          onOpenStill={(path) => setOpened({ path, from: 'grid' })}
        />
      ) : null}
      {opened ? (
        <StillViewer
          key={opened.path}
          stills={stills}
          total={total}
          title={title}
          startPath={opened.path}
          previewSizes={opened.from === 'grid' ? STILL_SIZES.grid : railSizes}
          findFrame={findFrame}
          onClose={() => setOpened(null)}
        />
      ) : null}
    </div>
  );
}
