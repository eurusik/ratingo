'use client';

import { useEffect, useLayoutEffect, type RefObject } from 'react';
import { ScrollShadow } from '@heroui/react';
import { useAuth } from '@ratingo/web-core/auth';
import { cn, pluralize } from '@ratingo/web-core/lib';
import { interpolate, useTranslation } from '@/shared/i18n';
import {
  formatCompactCount,
  preloadWhenIdle,
  railMemoryMarker,
  restoreRememberedRailScroll,
} from '@/shared/lib';
import { isOnlyStill, type TitleStills } from '@/pages/media-details/model/stills/stills';
import {
  hasMoreStills,
  usePrefetchGalleryStills,
  type StillsOwner,
} from '@/pages/media-details/model/stills/use-gallery-stills';
import { railSizesOf, StillThumb } from './still-thumb';
import { preloadGallery } from './stills-gallery';

const RAIL_MEMORY = 'stills';

interface StillsShowcaseProps {
  owner: StillsOwner;
  preview: TitleStills;
  scrollerRef: RefObject<HTMLDivElement | null>;
  onOpenStill: (path: string) => void;
  onOpenAll: () => void;
}

export function StillsShowcase({
  owner,
  preview,
  scrollerRef,
  onOpenStill,
  onOpenAll,
}: StillsShowcaseProps) {
  const { dict, locale } = useTranslation();
  const { canModerate } = useAuth();
  const hasMore = hasMoreStills(preview);
  const prefetchStills = usePrefetchGalleryStills(owner, hasMore);
  const isOnly = isOnlyStill(preview);
  const sizes = railSizesOf(preview);
  useLayoutEffect(() => {
    if (scrollerRef.current) restoreRememberedRailScroll(scrollerRef.current, RAIL_MEMORY);
  }, [scrollerRef]);
  useEffect(
    () =>
      preloadWhenIdle(async () => {
        prefetchStills();
        await preloadGallery({ hasMore, canModerate });
      }),
    [hasMore, canModerate, prefetchStills],
  );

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
          className={cn('flex gap-2.5 px-4 md:w-max md:gap-4 md:px-0', isOnly ? 'w-full' : 'w-max')}
        >
          {preview.items.map((still, index) => (
            <li key={still.path} className={cn('snap-start md:w-84', isOnly ? 'w-full' : 'w-70')}>
              <StillThumb
                still={still}
                number={index + 1}
                sizes={sizes}
                onOpen={onOpenStill}
                className="w-full"
              />
            </li>
          ))}
        </ul>
      </ScrollShadow>
      {hasMore ? (
        <button
          type="button"
          onClick={onOpenAll}
          className="flex min-h-12 items-center justify-center self-stretch rounded-full border border-separator px-5 text-[15px] font-semibold text-foreground transition-colors hover:bg-default active:bg-default md:self-start"
        >
          {interpolate(pluralize(preview.total, dict.details.stills.allCount, locale), {
            count: formatCompactCount(locale, preview.total),
          })}
        </button>
      ) : null}
    </div>
  );
}
