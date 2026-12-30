import { createPreloadedComponent } from '@/shared/lib';

export const FixTrailersDialog = createPreloadedComponent(() =>
  import('./fix-trailers-dialog').then((module) => module.FixTrailersDialog),
);
