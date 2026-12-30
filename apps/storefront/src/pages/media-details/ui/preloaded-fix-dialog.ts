import { FixTitleTextDialog } from '@/features/fix-text';
import { createPreloadedComponent } from '@/shared/lib';
import { FixPictureDialog } from './fix-picture/preloaded-dialog';

export const FixTitleDialog = createPreloadedComponent(async () => {
  const [module] = await Promise.all([
    import('./fix-title-dialog'),
    FixTitleTextDialog.preload(),
    FixPictureDialog.preload(),
  ]);
  return module.FixTitleDialog;
});
