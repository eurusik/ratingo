import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, asc, eq, isNull, ne, or, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import type { TeamMember } from '@/modules/fixes/domain/entities/team-member.entity';
import type {
  ITeamRepository,
  ModeratorGrant,
  TeamCandidate,
} from '@/modules/fixes/domain/repositories/team.repository.interface';
import { ModerationRole } from '@/modules/shared/moderation-roles';

const { users, moderationRoles, catalogRevisions } = schema;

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
        .leftJoin(
          moderationRoles,
          and(
            eq(moderationRoles.userId, users.id),
            eq(moderationRoles.role, ModerationRole.MODERATOR),
          ),
        )
        .where(
          and(
            isNull(users.deletedAt),
            or(
              eq(users.role, ModerationRole.ADMIN),
              eq(moderationRoles.role, ModerationRole.MODERATOR),
            ),
          ),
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

  async findCandidate(username: string): Promise<TeamCandidate | null> {
    const rows = await withDbError('find a person for the moderation team', this.logger, () =>
      this.db
        .select({ id: users.id, username: users.username, role: users.role })
        .from(users)
        .where(and(isNull(users.deletedAt), sql`lower(${users.username}) = lower(${username})`)),
    );
    const onlyMatch = rows.length === 1 ? rows[0] : undefined;
    const person = rows.find((row) => row.username === username) ?? onlyMatch;
    return person ? { id: person.id, isAdmin: person.role === ModerationRole.ADMIN } : null;
  }

  async grantModerator({ userId, grantedBy, now }: ModeratorGrant): Promise<boolean> {
    const grant = { role: ModerationRole.MODERATOR, grantedBy, grantedAt: now };
    const granted = await withDbError(
      'grant the role of a moderator',
      this.logger,
      () =>
        this.db
          .insert(moderationRoles)
          .values({ userId, ...grant })
          .onConflictDoUpdate({
            target: moderationRoles.userId,
            set: grant,
            setWhere: ne(moderationRoles.role, ModerationRole.MODERATOR),
          })
          .returning({ userId: moderationRoles.userId }),
      { userId },
    );
    return granted.length > 0;
  }

  async revokeModerator(userId: string): Promise<boolean> {
    const revoked = await withDbError(
      'revoke the role of a moderator',
      this.logger,
      () =>
        this.db
          .delete(moderationRoles)
          .where(
            and(
              eq(moderationRoles.userId, userId),
              eq(moderationRoles.role, ModerationRole.MODERATOR),
            ),
          )
          .returning({ userId: moderationRoles.userId }),
      { userId },
    );
    return revoked.length > 0;
  }
}
