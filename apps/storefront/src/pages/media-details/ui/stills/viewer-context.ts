'use client';

import { createContext, use } from 'react';
import type { TitleStill } from '@/pages/media-details/model/stills/stills';

interface OpenedStill {
  still: TitleStill;
  takeAway: (remove: () => void) => void;
}

export const OpenedStillContext = createContext<OpenedStill | null>(null);

export function useOpenedStill(): OpenedStill {
  const opened = use(OpenedStillContext);
  if (!opened) throw new Error('useOpenedStill needs a StillViewer around it');
  return opened;
}
