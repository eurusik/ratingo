'use client';

import type { ReactNode } from 'react';
import { Skeleton } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { FadingScrollRow } from '../edge-fade/fading-scroll-row';
import { LinkChip, type LinkChipProps } from '../link-chip/link-chip';

export type ChipNavItem = Omit<LinkChipProps, 'isCurrent' | 'children'> & {
  key: string;
  label: ReactNode;
};

interface ChipNavProps {
  label: string;
  items: readonly ChipNavItem[];
  current: string;
}

export function ChipNav({ label, items, current }: ChipNavProps) {
  const countedItems = items.map((item) => (item.count === undefined ? 'plain' : 'counted')).join();

  return (
    <FadingScrollRow activeKey={current} contentKey={countedItems}>
      <nav aria-label={label} className="w-max">
        <ul className="flex gap-2">
          {items.map(({ key, label: itemLabel, ...link }) => (
            <li key={key} className="shrink-0">
              <LinkChip {...link} isCurrent={key === current}>
                {itemLabel}
              </LinkChip>
            </li>
          ))}
        </ul>
      </nav>
    </FadingScrollRow>
  );
}

export function ChipRowSkeleton({ widths }: { widths: readonly string[] }) {
  return (
    <span className="flex gap-2">
      {widths.map((width) => (
        <Skeleton key={width} className={cn('h-11 shrink-0 rounded-full', width)} />
      ))}
    </span>
  );
}
