'use client';

import { createContext, use, type ReactNode } from 'react';
import type { HeroView } from '../model/hero-view';

const PageHeroContext = createContext<HeroView | null>(null);

export function PageHeroProvider({ view, children }: { view: HeroView; children: ReactNode }) {
  return <PageHeroContext value={view}>{children}</PageHeroContext>;
}

export function usePageHero(): HeroView | null {
  return use(PageHeroContext);
}
