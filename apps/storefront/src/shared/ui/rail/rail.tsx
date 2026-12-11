'use client';

import { useLayoutEffect, useRef, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { ScrollShadow } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { railMemoryMarker, restoreRememberedRailScroll } from '@/shared/lib';

type RailItemSize = 'card' | 'tile' | 'agenda';

interface RailProps {
  label: string;
  isOrdered?: boolean;
  itemSize?: RailItemSize;
  scrollerRef?: RefObject<HTMLDivElement | null>;
  memoryKey?: string;
  children: ReactNode;
}

const SCROLLER_CLASS =
  '@container -my-4 snap-x snap-mandatory scroll-px-4 overflow-y-hidden overscroll-x-contain md:mx-[calc(var(--page-gutter)*-1)] md:scroll-px-(--page-gutter)';

const LIST_BASE = 'flex w-max gap-3 px-4 py-4 md:px-(--page-gutter)';

const COLUMN_WIDTH =
  'md:*:w-[calc((100cqw-var(--page-gutter)-var(--rail-columns)*0.75rem)/(var(--rail-columns)+0.4))]';

const ITEMS_BY_SIZE: Record<RailItemSize, string> = {
  card: `${COLUMN_WIDTH} md:[--rail-columns:2] lg:[--rail-columns:3] 2xl:[--rail-columns:4]`,
  tile: `${COLUMN_WIDTH} md:[--rail-columns:5] lg:[--rail-columns:6] xl:[--rail-columns:7] 2xl:[--rail-columns:8]`,
  agenda: '[--rail-gap:0.75rem] md:gap-4 md:[--rail-gap:1rem]',
};

export function Rail({
  label,
  isOrdered = false,
  itemSize = 'card',
  scrollerRef,
  memoryKey = label,
  children,
}: RailProps) {
  const List = isOrdered ? 'ol' : 'ul';
  const ownScrollerRef = useRef<HTMLDivElement>(null);
  const scroller = scrollerRef ?? ownScrollerRef;

  useLayoutEffect(() => {
    if (scroller.current) restoreRememberedRailScroll(scroller.current, memoryKey);
  }, [scroller, memoryKey]);

  return (
    <ScrollShadow
      ref={scroller}
      {...railMemoryMarker(memoryKey)}
      orientation="horizontal"
      visibility="none"
      hideScrollBar
      className={SCROLLER_CLASS}
    >
      <List aria-label={label} className={`${LIST_BASE} ${ITEMS_BY_SIZE[itemSize]}`}>
        {children}
      </List>
    </ScrollShadow>
  );
}

interface RailItemProps {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}

export function RailItem({ children, className, style }: RailItemProps) {
  return (
    <li className={cn('shrink-0 snap-start', className)} style={style}>
      {children}
    </li>
  );
}
