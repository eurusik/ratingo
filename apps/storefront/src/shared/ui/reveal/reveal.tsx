'use client';

import type { ReactNode } from 'react';
import { useContentReveal } from '@/shared/lib';

const SWITCHED_CONTENT_OPACITY = 0.4;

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

export function SwitchedReveal(props: Pick<RevealProps, 'className' | 'children'>) {
  return <Reveal {...props} fromOpacity={SWITCHED_CONTENT_OPACITY} />;
}
