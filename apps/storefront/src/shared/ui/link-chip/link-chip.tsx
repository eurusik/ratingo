'use client';

import type { ComponentProps, ReactNode } from 'react';
import { buttonVariants } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { InPlaceLink } from '../in-place-link/in-place-link';

export type LinkChipProps = Omit<
  ComponentProps<typeof InPlaceLink>,
  'className' | 'aria-current'
> & {
  isCurrent: boolean;
  count?: ReactNode;
};

export function LinkChip({ isCurrent, count, children, ...link }: LinkChipProps) {
  return (
    <InPlaceLink
      {...link}
      aria-current={isCurrent ? 'page' : undefined}
      className={cn(
        buttonVariants({ size: 'sm', variant: isCurrent ? 'primary' : 'outline' }),
        'min-h-tap gap-1.5 rounded-full px-4 no-underline',
        isCurrent && 'border border-transparent',
      )}
    >
      {children}
      {count === undefined ? null : (
        <span className={cn('tabular-nums', isCurrent ? 'opacity-70' : 'text-muted')}>{count}</span>
      )}
    </InPlaceLink>
  );
}
