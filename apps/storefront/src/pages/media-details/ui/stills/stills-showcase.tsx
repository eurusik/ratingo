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
import { SectionFooterButton } from '@/shared/ui';
import { isOnlyStill, type TitleStills } from '@/pages/media-details/model/stills/stills';
import {
  hasMoreStills,
  usePrefetchGalleryStills,
  type StillsOwner,
} from '@/pages/media-details/model/stills/use-gallery-stills';
import { FOOTAGE_RAIL } from '../footage-layout';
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
        className={cn(FOOTAGE_RAIL, 'md:scroll-px-0')}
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
        <SectionFooterButton onPress={onOpenAll}>
          {interpolate(pluralize(preview.total, dict.details.stills.allCount, locale), {
            count: formatCompactCount(locale, preview.total),
          })}
        </SectionFooterButton>
      ) : null}
    </div>
  );
}
