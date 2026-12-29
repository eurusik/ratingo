import { createPreloadedComponent } from '@/shared/lib';

export const ModeratorWelcomeDialog = createPreloadedComponent(() =>
  import('./moderator-welcome-dialog').then((module) => module.ModeratorWelcomeDialog),
);
