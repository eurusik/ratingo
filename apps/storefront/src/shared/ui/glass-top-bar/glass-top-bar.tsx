'use client';

import { useSyncExternalStore, type ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { BackLink } from '../back-link/back-link';
import {
  GLASS_BUTTON,
  GLASS_BUTTON_RESTING,
  TOP_BAR_FRAME,
  TOP_BAR_RESTING,
  TOP_BAR_ROW,
} from './glass-top-bar-layout';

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

interface GlassTopBarProps {
  title: string;
  backHref: string;
  backLabel: string;
  resting?: ReactNode;
  trailing: (buttonClassName: string) => ReactNode;
}

export function GlassTopBar({ title, backHref, backLabel, resting, trailing }: GlassTopBarProps) {
  const isScrolled = useIsScrolledPast(TITLE_SHOWN_FROM_PX);
  const buttonClassName = cn(GLASS_BUTTON, isScrolled ? 'bg-transparent' : GLASS_BUTTON_RESTING);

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
        <BackLink fallbackHref={backHref} aria-label={backLabel} className={buttonClassName}>
          <ChevronLeft aria-hidden className="size-6" />
        </BackLink>
        <div className="flex min-w-0 flex-1 justify-center">
          {isScrolled ? (
            <span aria-hidden className="truncate text-base font-bold">
              {title}
            </span>
          ) : (
            resting
          )}
        </div>
        {trailing(buttonClassName)}
      </div>
    </div>
  );
}
