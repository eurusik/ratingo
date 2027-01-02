import { createPreloadedComponent } from '@/shared/lib';

export const FixBackdropDialog = createPreloadedComponent(() =>
  import('./fix-backdrop-dialog').then((module) => module.FixBackdropDialog),
);
