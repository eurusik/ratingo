import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, asc, desc, eq, isNull, lt, ne, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import {
  RoleAction,
  type RoleActionType,
  type RoleEvent,
} from '@/modules/fixes/domain/entities/role-event.entity';
import type { TeamCandidate } from '@/modules/fixes/domain/entities/team-candidate.entity';
import type { TeamMember } from '@/modules/fixes/domain/entities/team-member.entity';
import type {
  ITeamRepository,
  ModeratorGrant,
  ModeratorRevocation,
  TeamAccount,
} from '@/modules/fixes/domain/repositories/team.repository.interface';
import { MODERATION_NEWS_SINCE } from '@/modules/shared/moderation-roles';
import { ModerationRole, type ModerationRoleType } from '@/modules/shared/moderation-roles/domain';

import type { FixesTransaction } from '../stores/transaction';

const { users, moderationRoles, moderationRoleEvents, catalogRevisions, reviews } = schema;
const actors = alias(users, 'actors');
const isModeratorRow = eq(moderationRoles.role, ModerationRole.MODERATOR);
const hasSomethingUnseen = or(
  isNull(moderationRoles.welcomeSeenAt),
  lt(moderationRoles.welcomeSeenAt, MODERATION_NEWS_SINCE),
);

function toTeamRole(
  accountRole: string | null,
  grantedRole: string | null,
): ModerationRoleType | null {
  if (accountRole === ModerationRole.ADMIN) return ModerationRole.ADMIN;
  return grantedRole === ModerationRole.MODERATOR ? ModerationRole.MODERATOR : null;
}

@Injectable()
export class DrizzleTeamRepository implements ITeamRepository {
  private readonly logger = new Logger(DrizzleTeamRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async list(): Promise<TeamMember[]> {
    const rows = await withDbError('list the moderation team', this.logger, () =>
      this.db
        .select({
          id: users.id,
          username: users.username,
          avatarUrl: users.avatarUrl,
          isProfilePublic: users.isProfilePublic,
          role: users.role,
          changesCount: this.db.$count(catalogRevisions, eq(catalogRevisions.actorId, users.id)),
        })
        .from(users)
        .leftJoin(moderationRoles, and(eq(moderationRoles.userId, users.id), isModeratorRow))
        .where(
          and(isNull(users.deletedAt), or(eq(users.role, ModerationRole.ADMIN), isModeratorRow)),
        )
        .orderBy(
          sql`(${users.role} = ${ModerationRole.ADMIN}) desc nulls last`,
          asc(moderationRoles.grantedAt),
          asc(users.username),
        ),
    );
    return rows.map(({ role, isProfilePublic, ...person }) => ({
      ...person,
      isProfilePublic: isProfilePublic ?? false,
      role: role === ModerationRole.ADMIN ? ModerationRole.ADMIN : ModerationRole.MODERATOR,
    }));
  }

  async searchCandidates(name: string, limit: number): Promise<TeamCandidate[]> {
    const username = sql`lower(${users.username})`;
    const wanted = sql`lower(${name})`;
    const rows = await withDbError('search people for the moderation team', this.logger, () =>
      this.db
        .select({
          id: users.id,
          username: users.username,
          avatarUrl: users.avatarUrl,
          accountRole: users.role,
          grantedRole: moderationRoles.role,
          registeredAt: users.createdAt,
          reviewsCount: this.db.$count(
            reviews,
            and(eq(reviews.userId, users.id), eq(reviews.isDeleted, false)),
          ),
        })
        .from(users)
        .leftJoin(moderationRoles, eq(moderationRoles.userId, users.id))
        .where(and(isNull(users.deletedAt), sql`strpos(${username}, ${wanted}) > 0`))
        .orderBy(
          desc(sql`${users.username} = ${name}`),
          desc(sql`${username} = ${wanted}`),
          desc(sql`starts_with(${username}, ${wanted})`),
          asc(username),
          asc(users.id),
        )
        .limit(limit),
    );
    return rows.map(({ accountRole, grantedRole, ...person }) => ({
      ...person,
      role: toTeamRole(accountRole, grantedRole),
    }));
  }

  async listRoleEvents(limit: number): Promise<RoleEvent[]> {
    const rows = await withDbError('list the changes of moderation roles', this.logger, () =>
      this.db
        .select({
          id: moderationRoleEvents.id,
          action: moderationRoleEvents.action,
          person: { username: users.username },
          actor: { username: actors.username },
          createdAt: moderationRoleEvents.createdAt,
        })
        .from(moderationRoleEvents)
        .leftJoin(users, and(eq(users.id, moderationRoleEvents.userId), isNull(users.deletedAt)))
        .leftJoin(
          actors,
          and(eq(actors.id, moderationRoleEvents.actorId), isNull(actors.deletedAt)),
        )
        .where(eq(moderationRoleEvents.role, ModerationRole.MODERATOR))
        .orderBy(desc(moderationRoleEvents.createdAt), desc(moderationRoleEvents.id))
        .limit(limit),
    );
    return rows;
  }

  async findAccount(userId: string): Promise<TeamAccount | null> {
    const rows = await withDbError(
      'find a person for the moderation team',
      this.logger,
      () =>
        this.db
          .select({ role: users.role })
          .from(users)
          .where(and(eq(users.id, userId), isNull(users.deletedAt))),
      { userId },
    );
    const account = rows.at(0);
    return account ? { isAdmin: account.role === ModerationRole.ADMIN } : null;
  }

  async grantModerator({ userId, grantedBy, now }: ModeratorGrant): Promise<boolean> {
    const grant = {
      role: ModerationRole.MODERATOR,
      grantedBy,
      grantedAt: now,
      welcomeSeenAt: null,
    };
    return withDbError(
      'grant the role of a moderator',
      this.logger,
      () =>
        this.db.transaction(async (tx) => {
          const granted = await tx
            .insert(moderationRoles)
            .values({ userId, ...grant })
            .onConflictDoUpdate({
              target: moderationRoles.userId,
              set: grant,
              setWhere: ne(moderationRoles.role, ModerationRole.MODERATOR),
            })
            .returning({ userId: moderationRoles.userId });
          if (granted.length === 0) return false;
          await this.record(tx, RoleAction.GRANTED, { userId, actorId: grantedBy, now });
          return true;
        }),
      { userId },
    );
  }

  async revokeModerator({ userId, revokedBy, now }: ModeratorRevocation): Promise<boolean> {
    return withDbError(
      'revoke the role of a moderator',
      this.logger,
      () =>
        this.db.transaction(async (tx) => {
          const revoked = await tx
            .delete(moderationRoles)
            .where(and(eq(moderationRoles.userId, userId), isModeratorRow))
            .returning({ userId: moderationRoles.userId });
          if (revoked.length === 0) return false;
          await this.record(tx, RoleAction.REVOKED, { userId, actorId: revokedBy, now });
          return true;
        }),
      { userId },
    );
  }

  async markWelcomeSeen(userId: string, now: Date): Promise<void> {
    await withDbError(
      'mark the welcome of a moderator as seen',
      this.logger,
      () =>
        this.db
          .update(moderationRoles)
          .set({ welcomeSeenAt: now })
          .where(and(eq(moderationRoles.userId, userId), isModeratorRow, hasSomethingUnseen)),
      { userId },
    );
  }

  private async record(
    tx: FixesTransaction,
    action: RoleActionType,
    { userId, actorId, now }: { userId: string; actorId: string; now: Date },
  ): Promise<void> {
    await tx
      .insert(moderationRoleEvents)
      .values({ userId, actorId, role: ModerationRole.MODERATOR, action, createdAt: now });
  }
}
