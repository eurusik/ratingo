import { FixTitleTextDialog } from '@/features/fix-text';
import { createPreloadedComponent } from '@/shared/lib';
import { FixFactsDialog } from './fix-facts/preloaded-dialog';
import { FixPictureDialog } from './fix-picture/preloaded-dialog';
import { FixTrailersDialog } from './fix-trailers/preloaded-dialog';

export const FixTitleDialog = createPreloadedComponent(async () => {
  const [module] = await Promise.all([
    import('./fix-title-dialog'),
    FixTitleTextDialog.preload(),
    FixFactsDialog.preload(),
    FixPictureDialog.preload(),
    FixTrailersDialog.preload(),
  ]);
  return module.FixTitleDialog;
});
