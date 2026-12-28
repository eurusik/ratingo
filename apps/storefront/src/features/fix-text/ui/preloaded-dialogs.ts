import { createPreloadedComponent } from '@/shared/lib';

export const FixTitleDialog = createPreloadedComponent(() =>
  import('./fix-title-dialog').then((module) => module.FixTitleDialog),
);

export const FixEpisodeDialog = createPreloadedComponent(() =>
  import('./fix-episode-dialog').then((module) => module.FixEpisodeDialog),
);
