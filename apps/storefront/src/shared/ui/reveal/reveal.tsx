'use client';

import type { ReactNode } from 'react';
import { useContentReveal } from '@/shared/lib';

interface RevealProps {
  isEnabled?: boolean;
  fromOpacity?: number;
  className?: string;
  children: ReactNode;
}

export function Reveal({ isEnabled = true, fromOpacity, className, children }: RevealProps) {
  const ref = useContentReveal<HTMLDivElement>(isEnabled, fromOpacity);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

export function AppearingReveal(props: Omit<RevealProps, 'fromOpacity'>) {
  return <Reveal {...props} fromOpacity={0} />;
}
