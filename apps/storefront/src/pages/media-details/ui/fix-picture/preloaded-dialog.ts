import { createPreloadedComponent } from '@/shared/lib';

export const FixPosterDialog = createPreloadedComponent(() =>
  import('./fix-poster-dialog').then((module) => module.FixPosterDialog),
);
