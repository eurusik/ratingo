import { createPreloadedComponent } from '@/shared/lib';

export const AddModeratorDialog = createPreloadedComponent(() =>
  import('./add-moderator-dialog').then((module) => module.AddModeratorDialog),
);

export const AppointDialog = createPreloadedComponent(() =>
  import('./appoint-dialog').then((module) => module.AppointDialog),
);
