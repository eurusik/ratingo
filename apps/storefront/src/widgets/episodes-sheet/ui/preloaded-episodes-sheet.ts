import { createPreloadedComponent } from '@/shared/lib';

const ignoreFailedPreload = () => undefined;

export const EpisodesSheet = createPreloadedComponent(() =>
  import('./episodes-sheet').then((module) => module.EpisodesSheet),
);

export function preloadEpisodesSheet(): void {
  EpisodesSheet.preload().catch(ignoreFailedPreload);
}
