import { createPreloadedComponent } from '@/shared/lib';

export const FixTitleTextDialog = createPreloadedComponent(() =>
  import('./fix-title-text-dialog').then((module) => module.FixTitleTextDialog),
);

export const FixEpisodeDialog = createPreloadedComponent(() =>
  import('./fix-episode-dialog').then((module) => module.FixEpisodeDialog),
);
