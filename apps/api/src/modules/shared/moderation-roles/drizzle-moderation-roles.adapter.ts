import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, eq, isNull } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';

import { ModerationRole, type ModerationAccess, type ModerationRoleType } from './domain';
import type { ModerationRolesPort } from './moderation-roles.port';

const { users, moderationRoles } = schema;
const granters = alias(users, 'granters');

@Injectable()
export class DrizzleModerationRolesAdapter implements ModerationRolesPort {
  private readonly logger = new Logger(DrizzleModerationRolesAdapter.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async findRole(userId: string): Promise<ModerationRoleType | null> {
    return (await this.findAccess(userId)).role;
  }

  async findAccess(userId: string): Promise<ModerationAccess> {
    const rows = await withDbError(
      'read a moderation role',
      this.logger,
      () =>
        this.db
          .select({
            accountRole: users.role,
            grantedRole: moderationRoles.role,
            welcomeSeenAt: moderationRoles.welcomeSeenAt,
            grantedBy: granters.username,
          })
          .from(users)
          .leftJoin(moderationRoles, eq(moderationRoles.userId, users.id))
          .leftJoin(
            granters,
            and(eq(granters.id, moderationRoles.grantedBy), isNull(granters.deletedAt)),
          )
          .where(and(eq(users.id, userId), isNull(users.deletedAt))),
      { userId },
    );
    const account = rows.at(0);
    if (account?.accountRole === ModerationRole.ADMIN) {
      return { role: ModerationRole.ADMIN, welcome: null };
    }
    if (account?.grantedRole !== ModerationRole.MODERATOR) return { role: null, welcome: null };
    return {
      role: ModerationRole.MODERATOR,
      welcome: account.welcomeSeenAt === null ? { grantedBy: account.grantedBy } : null,
    };
  }
}
