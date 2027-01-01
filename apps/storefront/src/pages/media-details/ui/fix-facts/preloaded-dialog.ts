import { createPreloadedComponent } from '@/shared/lib';

export const FixFactsDialog = createPreloadedComponent(() =>
  import('./fix-facts-dialog').then((module) => module.FixFactsDialog),
);
