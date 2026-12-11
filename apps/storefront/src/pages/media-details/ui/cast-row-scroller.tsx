'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { ScrollShadow } from '@heroui/react';
import { railMemoryMarker, restoreRememberedRailScroll } from '@/shared/lib';

const CAST_ROW_MEMORY = 'cast';

interface CastRowScrollerProps {
  label: string;
  isFocusable: boolean;
  children: ReactNode;
}

export function CastRowScroller({ label, isFocusable, children }: CastRowScrollerProps) {
  const scroller = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (scroller.current) restoreRememberedRailScroll(scroller.current, CAST_ROW_MEMORY);
  }, []);

  return (
    <ScrollShadow
      ref={scroller}
      {...railMemoryMarker(CAST_ROW_MEMORY)}
      orientation="horizontal"
      visibility="none"
      hideScrollBar
      tabIndex={isFocusable ? 0 : undefined}
      role="region"
      aria-label={label}
      className="-mx-4 snap-x scroll-px-4 overscroll-x-contain rounded-xl md:mx-0 md:overflow-visible"
    >
      {children}
    </ScrollShadow>
  );
}
