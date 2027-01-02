'use client';

import { use, useState, type ReactNode } from 'react';
import { runningNavigationAnimation } from '@ratingo/ui/motion';

export function AfterNavigationTransition({ children }: { children: ReactNode }) {
  const [animationOnArrival] = useState(runningNavigationAnimation);
  if (animationOnArrival) use(animationOnArrival);
  return children;
}
