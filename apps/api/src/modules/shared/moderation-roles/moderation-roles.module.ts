import { Module } from '@nestjs/common';

import { DrizzleModerationRolesAdapter } from './drizzle-moderation-roles.adapter';
import { MODERATION_ROLES_PORT } from './moderation-roles.port';

@Module({
  providers: [{ provide: MODERATION_ROLES_PORT, useClass: DrizzleModerationRolesAdapter }],
  exports: [MODERATION_ROLES_PORT],
})
export class ModerationRolesModule {}
