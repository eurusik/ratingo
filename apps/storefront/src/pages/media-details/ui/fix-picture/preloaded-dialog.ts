import { createPreloadedComponent } from '@/shared/lib';

export const FixPictureDialog = createPreloadedComponent(() =>
  import('./fix-picture-dialog').then((module) => module.FixPictureDialog),
);
