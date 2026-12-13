import { Inject, Injectable } from '@nestjs/common';

import { sql, type SQL } from 'drizzle-orm';

import { firstOrUndefined } from '@/common/utils/array.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import type {
  ListReactorsQuery,
  ReactionTarget,
  Reactor,
  ReactorsCursor,
} from '@/modules/reviews/domain/entities/review-reaction.entity';

import { toReactor, type ReactorRow } from '../mappers/reactor-row.mapper';
import { REACTION_TABLES, type ReactionsDb } from '../repositories/reaction-tables';

export interface ReactorsSlice {
  hiddenCount: number;
  data: Reactor[];
  nextCursor: ReactorsCursor | null;
}

@Injectable()
export class ReviewReactorsQuery {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: ReactionsDb,
  ) {}

  async execute(target: ReactionTarget, query: ListReactorsQuery): Promise<ReactorsSlice> {
    const tables = REACTION_TABLES[target.kind];
    const { reactions } = tables;
    const { users } = schema;

    const reactedAt: SQL = query.reaction
      ? sql`date_trunc('milliseconds', max(${reactions.createdAt}) filter (where ${reactions.reaction} = ${query.reaction}))`
      : sql`date_trunc('milliseconds', max(${reactions.createdAt}))`;
    const hasReaction: SQL = query.reaction
      ? sql`bool_or(${reactions.reaction} = ${query.reaction})`
      : sql`true`;
    const isPublic = sql`coalesce(${users.isProfilePublic}, false)`;
    const afterCursor = query.cursor
      ? sql`and (${reactedAt}, ${reactions.userId}) < (${query.cursor.reactedAt.toISOString()}::timestamptz, ${query.cursor.userId}::uuid)`
      : sql``;

    const hiddenRow = firstOrUndefined(
      Array.from(
        await this.db.execute<{ hidden: number }>(sql`
          select count(*)::int as hidden from (
            select ${reactions.userId}
            from ${reactions}
            join ${users} on ${users.id} = ${reactions.userId}
            where ${tables.targetColumn} = ${target.id} and not ${isPublic}
            group by ${reactions.userId}
            having ${hasReaction}
          ) as hidden_reactors
        `),
      ),
    );

    const rows = Array.from(
      await this.db.execute<ReactorRow>(sql`
        select
          ${reactions.userId} as user_id,
          ${users.username} as username,
          ${users.avatarUrl} as avatar_url,
          array_agg(${reactions.reaction}::text order by ${reactions.createdAt}) as reactions,
          ${reactedAt} as reacted_at
        from ${reactions}
        join ${users} on ${users.id} = ${reactions.userId}
        where ${tables.targetColumn} = ${target.id} and ${isPublic}
        group by ${reactions.userId}, ${users.username}, ${users.avatarUrl}
        having ${hasReaction} ${afterCursor}
        order by reacted_at desc, ${reactions.userId} desc
        limit ${query.limit + 1}
      `),
    );

    const data = rows.slice(0, query.limit).map(toReactor);
    const last = data.at(-1);

    return {
      hiddenCount: Number(hiddenRow?.hidden ?? 0),
      data,
      nextCursor:
        rows.length > query.limit && last
          ? { reactedAt: last.reactedAt, userId: last.user.id }
          : null,
    };
  }
}
