'use client';

import type { ReactNode } from 'react';
import { useContentReveal } from '@/shared/lib';

interface RevealProps {
  isEnabled?: boolean;
  className?: string;
  children: ReactNode;
}

export function Reveal({ isEnabled = true, className, children }: RevealProps) {
  const ref = useContentReveal<HTMLDivElement>(isEnabled);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
