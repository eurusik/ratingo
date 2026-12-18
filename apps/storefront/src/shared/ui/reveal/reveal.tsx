'use client';

import type { ReactNode } from 'react';
import { useContentReveal } from '@/shared/lib';

export function Reveal({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useContentReveal<HTMLDivElement>();
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
