'use client';

import { useRef, useSyncExternalStore, type ReactNode, type RefObject } from 'react';
import { ChevronLeft } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { BackLink } from '../back-link/back-link';
import {
  GLASS_BUTTON,
  GLASS_BUTTON_RESTING,
  PAGE_TITLE_SELECTOR,
  TOP_BAR_FRAME,
  TOP_BAR_RESTING,
  TOP_BAR_ROW,
} from './glass-top-bar-layout';

type PageTitlePosition = 'below-bar' | 'under-bar' | 'above-bar';

function subscribeToScroll(onChange: () => void): () => void {
  window.addEventListener('scroll', onChange, { passive: true });
  return () => window.removeEventListener('scroll', onChange);
}

function measureTitlePosition(bar: HTMLElement | null): PageTitlePosition {
  const title = bar?.parentElement?.querySelector(PAGE_TITLE_SELECTOR)?.getBoundingClientRect();
  if (!bar || !title) return 'below-bar';
  const barBottom = bar.getBoundingClientRect().bottom;
  if (title.top >= barBottom) return 'below-bar';
  return title.bottom > barBottom ? 'under-bar' : 'above-bar';
}

const positionOnServer = (): PageTitlePosition => 'below-bar';

function usePageTitlePosition(bar: RefObject<HTMLElement | null>): PageTitlePosition {
  return useSyncExternalStore(
    subscribeToScroll,
    () => measureTitlePosition(bar.current),
    positionOnServer,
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
  const bar = useRef<HTMLDivElement>(null);
  const titlePosition = usePageTitlePosition(bar);
  const isCoveringPage = titlePosition !== 'below-bar';
  const buttonClassName = cn(
    GLASS_BUTTON,
    isCoveringPage ? 'bg-transparent' : GLASS_BUTTON_RESTING,
  );

  return (
    <div
      ref={bar}
      data-top-bar
      data-glass-bar={isCoveringPage || undefined}
      className={cn(
        TOP_BAR_FRAME,
        isCoveringPage ? 'border-separator bg-background/85 backdrop-blur-xl' : TOP_BAR_RESTING,
      )}
    >
      <div className={TOP_BAR_ROW}>
        <BackLink fallbackHref={backHref} aria-label={backLabel} className={buttonClassName}>
          <ChevronLeft aria-hidden className="size-6" />
        </BackLink>
        <div className="flex min-w-0 flex-1 justify-center">
          {titlePosition === 'above-bar' ? (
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
