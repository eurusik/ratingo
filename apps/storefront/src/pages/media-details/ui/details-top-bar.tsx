'use client';

import { useSyncExternalStore } from 'react';
import { ChevronLeft } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { BackLink } from '@/shared/ui';
import { useTranslation } from '@/shared/i18n';
import {
  GLASS_BUTTON,
  GLASS_BUTTON_RESTING,
  TOP_BAR_FRAME,
  TOP_BAR_RESTING,
  TOP_BAR_ROW,
} from './details-top-bar-layout';
import { MoreMenu, type MoreMenuMedia } from './more-menu';
import { WatchingNowBadge } from './watching-now-badge';

const TITLE_SHOWN_FROM_PX = 260;

function subscribeToScroll(onChange: () => void): () => void {
  window.addEventListener('scroll', onChange, { passive: true });
  return () => window.removeEventListener('scroll', onChange);
}

const readNotScrolledOnServer = () => false;

function useIsScrolledPast(offset: number): boolean {
  return useSyncExternalStore(
    subscribeToScroll,
    () => window.scrollY > offset,
    readNotScrolledOnServer,
  );
}

interface DetailsTopBarProps {
  media: MoreMenuMedia;
  backHref: string;
  watchingLabel?: string;
}

export function DetailsTopBar({ media, backHref, watchingLabel }: DetailsTopBarProps) {
  const { dict } = useTranslation();
  const isScrolled = useIsScrolledPast(TITLE_SHOWN_FROM_PX);
  const buttonTone = isScrolled ? 'bg-transparent' : GLASS_BUTTON_RESTING;

  return (
    <div
      data-top-bar
      data-glass-bar={isScrolled || undefined}
      className={cn(
        TOP_BAR_FRAME,
        isScrolled ? 'border-separator bg-background/85 backdrop-blur-xl' : TOP_BAR_RESTING,
      )}
    >
      <div className={TOP_BAR_ROW}>
        <BackLink
          fallbackHref={backHref}
          aria-label={dict.details.back}
          className={cn(GLASS_BUTTON, buttonTone)}
        >
          <ChevronLeft aria-hidden className="size-6" />
        </BackLink>
        <div className="flex min-w-0 flex-1 justify-center">
          {isScrolled ? (
            <span aria-hidden className="truncate text-base font-bold">
              {media.title}
            </span>
          ) : watchingLabel ? (
            <WatchingNowBadge label={watchingLabel} />
          ) : null}
        </div>
        <MoreMenu media={media} className={cn(GLASS_BUTTON, buttonTone)} />
      </div>
    </div>
  );
}
