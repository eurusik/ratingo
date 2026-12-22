'use client';

import { useEffect, useRef } from 'react';
import { takeArrival, useIsArrivalWaiting } from '@/entities/notification';
import { prefersReducedMotion } from '@/shared/lib';
import { onceInSight } from './bell-in-sight';

const SWING: Keyframe[] = [
  { rotate: '0deg' },
  { rotate: '15deg', offset: 0.18 },
  { rotate: '-12deg', offset: 0.38 },
  { rotate: '8deg', offset: 0.58 },
  { rotate: '-4deg', offset: 0.78 },
  { rotate: '0deg' },
];
const SWING_TIMING = { duration: 600, easing: 'ease-in-out' };

const POP: Keyframe[] = [{ scale: 0.5 }, { scale: 1.18, offset: 0.6 }, { scale: 1 }];
const POP_TIMING = { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' };

export function useBellSignal(unreadCount: number) {
  const bell = useRef<HTMLSpanElement>(null);
  const counter = useRef<HTMLSpanElement>(null);
  const isDue = useIsArrivalWaiting() && unreadCount > 0;

  useEffect(() => {
    if (!isDue || !bell.current) return;
    return onceInSight(bell.current, () => {
      if (!takeArrival() || prefersReducedMotion()) return;
      bell.current?.animate(SWING, SWING_TIMING);
      counter.current?.animate(POP, POP_TIMING);
    });
  }, [isDue]);

  return { bell, counter };
}
