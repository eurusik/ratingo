'use client';

import { useEffect } from 'react';
import { letTouchStopScroll } from './touch-stops-scroll';

export function TouchStopsScrollGuard() {
  useEffect(letTouchStopScroll, []);
  return null;
}
