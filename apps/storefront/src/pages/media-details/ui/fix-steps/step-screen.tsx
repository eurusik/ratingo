'use client';

import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { scrollContainerOf } from '@/shared/lib';

export const RETURN_FOCUS = { 'data-return-focus': '' } as const;

const RETURN_FOCUS_SELECTOR = '[data-return-focus]';

const MOTION = {
  forward: 'motion-safe:animate-screen-forward md:motion-safe:animate-fade-in',
  back: 'motion-safe:animate-screen-back md:motion-safe:animate-fade-in',
  instant: '',
} as const;

interface StepScreenProps {
  label: string;
  motion?: keyof typeof MOTION;
  keptScroll?: RefObject<number>;
  children: ReactNode;
}

export function StepScreen({ label, motion, keptScroll, children }: StepScreenProps) {
  const ref = useRef<HTMLDivElement>(null);
  const hasArrivedByStep = motion !== undefined;

  useLayoutEffect(() => {
    const screen = ref.current;
    if (!screen) return undefined;
    const scroller = scrollContainerOf(screen);
    if (scroller) scroller.scrollTop = keptScroll?.current ?? 0;
    if (hasArrivedByStep) {
      const target = screen.querySelector<HTMLElement>(RETURN_FOCUS_SELECTOR) ?? screen;
      target.focus({ preventScroll: true });
    }
    return () => {
      if (scroller && keptScroll) keptScroll.current = scroller.scrollTop;
    };
  }, [keptScroll, hasArrivedByStep]);

  return (
    <div
      ref={ref}
      role="group"
      aria-label={label}
      tabIndex={-1}
      className={`flex flex-1 flex-col gap-4.5 text-foreground outline-none ${motion ? MOTION[motion] : ''}`}
    >
      {children}
    </div>
  );
}
