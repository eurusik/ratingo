import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, eq, isNull } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';

import { ModerationRole, type ModerationRoleType } from './domain';
import type { ModerationRolesPort } from './moderation-roles.port';

const { users, moderationRoles } = schema;

@Injectable()
export class DrizzleModerationRolesAdapter implements ModerationRolesPort {
  private readonly logger = new Logger(DrizzleModerationRolesAdapter.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async findRole(userId: string): Promise<ModerationRoleType | null> {
    const rows = await withDbError(
      'read a moderation role',
      this.logger,
      () =>
        this.db
          .select({ accountRole: users.role, grantedRole: moderationRoles.role })
          .from(users)
          .leftJoin(moderationRoles, eq(moderationRoles.userId, users.id))
          .where(and(eq(users.id, userId), isNull(users.deletedAt))),
      { userId },
    );
    const account = rows.at(0);
    if (account?.accountRole === ModerationRole.ADMIN) return ModerationRole.ADMIN;
    return account?.grantedRole === ModerationRole.MODERATOR ? ModerationRole.MODERATOR : null;
  }
}
