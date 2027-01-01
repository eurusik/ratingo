import { FixTitleTextDialog } from '@/features/fix-text';
import { createPreloadedComponent } from '@/shared/lib';
import { FixBackdropDialog } from './fix-backdrop/preloaded-dialog';
import { FixFactsDialog } from './fix-facts/preloaded-dialog';
import { FixPosterDialog } from './fix-picture/preloaded-dialog';
import { FixStillsDialog } from './fix-stills/preloaded-dialog';
import { FixTrailersDialog } from './fix-trailers/preloaded-dialog';

export const FixTitleDialog = createPreloadedComponent(async () => {
  const [module] = await Promise.all([
    import('./fix-title-dialog'),
    FixTitleTextDialog.preload(),
    FixFactsDialog.preload(),
    FixPosterDialog.preload(),
    FixBackdropDialog.preload(),
    FixTrailersDialog.preload(),
    FixStillsDialog.preload(),
  ]);
  return module.FixTitleDialog;
});
