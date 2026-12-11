'use client';

import type { ComponentProps, ReactNode } from 'react';
import Link from 'next/link';
import { buttonVariants } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';

export type LinkChipProps = Omit<ComponentProps<typeof Link>, 'className' | 'aria-current'> & {
  isCurrent: boolean;
  count?: ReactNode;
};

export function LinkChip({ isCurrent, count, children, ...link }: LinkChipProps) {
  return (
    <Link
      {...link}
      aria-current={isCurrent ? 'page' : undefined}
      className={cn(
        buttonVariants({ size: 'sm', variant: isCurrent ? 'primary' : 'outline' }),
        'min-h-tap gap-1.5 rounded-full px-4 no-underline',
      )}
    >
      {children}
      {count === undefined ? null : (
        <span className={cn('tabular-nums', isCurrent ? 'opacity-70' : 'text-muted')}>{count}</span>
      )}
    </Link>
  );
}
