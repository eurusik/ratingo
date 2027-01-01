import { createPreloadedComponent } from '@/shared/lib';

export const FixStillsDialog = createPreloadedComponent(() =>
  import('./fix-stills-dialog').then((module) => module.FixStillsDialog),
);
