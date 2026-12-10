'use client';

import { createContext, use } from 'react';
import type { MissingTitle } from './use-open-missing-title';

export const MissingTitleOpenerContext = createContext<((title: MissingTitle) => void) | null>(
  null,
);

export function useMissingTitleOpener(): (title: MissingTitle) => void {
  const open = use(MissingTitleOpenerContext);
  if (!open) throw new Error('useMissingTitleOpener needs a MissingTitleDialog above it');
  return open;
}
