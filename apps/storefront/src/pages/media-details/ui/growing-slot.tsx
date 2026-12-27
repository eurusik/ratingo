'use client';

import type { ReactNode } from 'react';
import { cn } from '@ratingo/web-core/lib';

interface GrowingSlotProps {
  isOpen: boolean;
  className?: string;
  children: ReactNode;
}

export function GrowingSlot({ isOpen, className, children }: GrowingSlotProps) {
  return (
    <div
      aria-hidden={!isOpen}
      className={cn(
        'grid transition-[grid-template-rows,opacity,visibility] duration-250 ease-out motion-reduce:transition-none',
        isOpen ? 'grid-rows-[1fr]' : 'invisible grid-rows-[0fr] opacity-0',
        className,
      )}
    >
      <div
        className={cn(
          'min-h-0',
          isOpen ? 'overflow-clip [overflow-clip-margin:4px]' : 'overflow-hidden',
        )}
      >
        {children}
      </div>
    </div>
  );
}
