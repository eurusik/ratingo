import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { NotFoundException } from '@/common/exceptions/not-found.exception';
import { firstOrUndefined } from '@/common/utils/array.utils';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import {
  REACTION_TYPE_VALUES,
  type ReactionType,
} from '@/modules/reviews/domain/constants/review.constants';
import {
  emptyReactionCounts,
  type ListReactorsQuery,
  type ReactionCounts,
  type ReactionSummary,
  type ReactionTarget,
  type ReactionTargetKind,
  type Reactor,
  type ReactorsPage,
} from '@/modules/reviews/domain/entities/review-reaction.entity';
import type { IReviewReactionRepository } from '@/modules/reviews/domain/repositories/review-reaction.repository.interface';

type Db = PostgresJsDatabase<typeof schema>;
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

interface ReactionTables {
  reactions: typeof schema.reviewReactions | typeof schema.reviewReplyReactions;
  targetColumn: typeof schema.reviewReactions.reviewId | typeof schema.reviewReplyReactions.replyId;
  target: typeof schema.reviews | typeof schema.reviewReplies;
  notFound: ErrorCode;
}

const TABLES: Record<ReactionTargetKind, ReactionTables> = {
  review: {
    reactions: schema.reviewReactions,
    targetColumn: schema.reviewReactions.reviewId,
    target: schema.reviews,
    notFound: ErrorCode.REVIEW_NOT_FOUND,
  },
  reply: {
    reactions: schema.reviewReplyReactions,
    targetColumn: schema.reviewReplyReactions.replyId,
    target: schema.reviewReplies,
    notFound: ErrorCode.REPLY_NOT_FOUND,
  },
};

interface ReactorRow extends Record<string, unknown> {
  user_id: string;
  username: string;
  avatar_url: string | null;
  reactions: ReactionType[];
  reacted_at: Date | string;
}

function isReactionType(value: string): value is ReactionType {
  return (REACTION_TYPE_VALUES as readonly string[]).includes(value);
}

function toCounts(rows: { reaction: string; count: number }[]): ReactionCounts {
  const counts = emptyReactionCounts();
  for (const row of rows) {
    if (isReactionType(row.reaction)) counts[row.reaction] = Number(row.count);
  }
  return counts;
}

/**
 * Drizzle implementation of reactions on reviews and replies.
 * `reactors_count` on the target row is recounted inside the same transaction
 * that changes a reaction, with the target row locked, so concurrent toggles
 * never leave it stale.
 */
@Injectable()
export class DrizzleReviewReactionRepository implements IReviewReactionRepository {
  private readonly logger = new Logger(DrizzleReviewReactionRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: Db,
  ) {}

  async add(
    target: ReactionTarget,
    userId: string,
    reaction: ReactionType,
  ): Promise<ReactionSummary> {
    return withDbError(
      'add reaction',
      this.logger,
      () =>
        this.db.transaction(async (tx) => {
          await this.lockTarget(tx, target);
          if (target.kind === 'review') {
            await tx
              .insert(schema.reviewReactions)
              .values({ reviewId: target.id, userId, reaction })
              .onConflictDoNothing();
          } else {
            await tx
              .insert(schema.reviewReplyReactions)
              .values({ replyId: target.id, userId, reaction })
              .onConflictDoNothing();
          }
          return this.recount(tx, target);
        }),
      { kind: target.kind, targetId: target.id, reaction },
    );
  }

  async remove(
    target: ReactionTarget,
    userId: string,
    reaction: ReactionType,
  ): Promise<ReactionSummary> {
    return withDbError(
      'remove reaction',
      this.logger,
      () =>
        this.db.transaction(async (tx) => {
          const tables = TABLES[target.kind];
          await this.lockTarget(tx, target);
          await tx
            .delete(tables.reactions)
            .where(
              and(
                eq(tables.targetColumn, target.id),
                eq(tables.reactions.userId, userId),
                eq(tables.reactions.reaction, reaction),
              ),
            );
          return this.recount(tx, target);
        }),
      { kind: target.kind, targetId: target.id, reaction },
    );
  }

  async summariesFor(
    kind: ReactionTargetKind,
    ids: string[],
  ): Promise<Map<string, ReactionSummary>> {
    if (ids.length === 0) return new Map();
    const tables = TABLES[kind];

    return withDbError(
      'reaction summaries',
      this.logger,
      async () => {
        const rows = await this.db
          .select({
            targetId: tables.targetColumn,
            reaction: tables.reactions.reaction,
            count: sql<number>`count(*)::int`,
          })
          .from(tables.reactions)
          .where(inArray(tables.targetColumn, ids))
          .groupBy(tables.targetColumn, tables.reactions.reaction);

        const distinct = await this.db
          .select({
            targetId: tables.targetColumn,
            reactors: sql<number>`count(distinct ${tables.reactions.userId})::int`,
          })
          .from(tables.reactions)
          .where(inArray(tables.targetColumn, ids))
          .groupBy(tables.targetColumn);

        const result = new Map<string, ReactionSummary>();
        for (const row of distinct) {
          result.set(row.targetId, {
            counts: emptyReactionCounts(),
            reactorsCount: Number(row.reactors),
          });
        }
        for (const row of rows) {
          const summary = result.get(row.targetId);
          if (summary && isReactionType(row.reaction)) {
            summary.counts[row.reaction] = Number(row.count);
          }
        }
        return result;
      },
      { kind, ids: ids.length },
    );
  }

  async mineFor(
    kind: ReactionTargetKind,
    userId: string,
    ids: string[],
  ): Promise<Map<string, ReactionType[]>> {
    if (ids.length === 0) return new Map();
    const tables = TABLES[kind];

    return withDbError(
      'my reactions',
      this.logger,
      async () => {
        const rows = await this.db
          .select({ targetId: tables.targetColumn, reaction: tables.reactions.reaction })
          .from(tables.reactions)
          .where(and(eq(tables.reactions.userId, userId), inArray(tables.targetColumn, ids)))
          .orderBy(tables.reactions.createdAt);

        const result = new Map<string, ReactionType[]>();
        for (const row of rows) {
          if (!isReactionType(row.reaction)) continue;
          const mine = result.get(row.targetId) ?? [];
          mine.push(row.reaction);
          result.set(row.targetId, mine);
        }
        return result;
      },
      { kind, ids: ids.length },
    );
  }

  async listReactors(target: ReactionTarget, query: ListReactorsQuery): Promise<ReactorsPage> {
    const tables = TABLES[target.kind];

    return withDbError(
      'list reactors',
      this.logger,
      async () => {
        const countRows = await this.db
          .select({ reaction: tables.reactions.reaction, count: sql<number>`count(*)::int` })
          .from(tables.reactions)
          .where(eq(tables.targetColumn, target.id))
          .groupBy(tables.reactions.reaction);

        const reactedAt: SQL = query.reaction
          ? sql`date_trunc('milliseconds', max(r.created_at) filter (where r.reaction = ${query.reaction}))`
          : sql`date_trunc('milliseconds', max(r.created_at))`;
        const hasReaction: SQL = query.reaction
          ? sql`bool_or(r.reaction = ${query.reaction})`
          : sql`true`;
        const isPublic = sql`coalesce(u.is_profile_public, false)`;

        const hiddenRow = firstOrUndefined(
          Array.from(
            await this.db.execute<{ hidden: number } & Record<string, unknown>>(sql`
              select count(*)::int as hidden from (
                select r.user_id
                from ${tables.reactions} r
                join ${schema.users} u on u.id = r.user_id
                where ${sql.raw(`r.${tables.targetColumn.name}`)} = ${target.id}
                  and not ${isPublic}
                group by r.user_id
                having ${hasReaction}
              ) hidden
            `),
          ),
        );

        const cursor = query.cursor
          ? sql`and (${reactedAt}, r.user_id) < (${query.cursor.reactedAt.toISOString()}::timestamptz, ${query.cursor.userId}::uuid)`
          : sql``;

        const rows = Array.from(
          await this.db.execute<ReactorRow>(sql`
            select
              r.user_id,
              u.username,
              u.avatar_url,
              array_agg(r.reaction::text order by r.created_at) as reactions,
              ${reactedAt} as reacted_at
            from ${tables.reactions} r
            join ${schema.users} u on u.id = r.user_id
            where ${sql.raw(`r.${tables.targetColumn.name}`)} = ${target.id}
              and ${isPublic}
            group by r.user_id, u.username, u.avatar_url
            having ${hasReaction} ${cursor}
            order by reacted_at desc, r.user_id desc
            limit ${query.limit + 1}
          `),
        );

        const page = rows.slice(0, query.limit).map((row): Reactor => ({
          user: { id: row.user_id, username: row.username, avatarUrl: row.avatar_url },
          reactions: row.reactions.filter(isReactionType),
          reactedAt: new Date(row.reacted_at),
        }));
        const last = page.at(-1);

        return {
          counts: toCounts(countRows),
          hiddenCount: Number(hiddenRow?.hidden ?? 0),
          data: page,
          nextCursor:
            rows.length > query.limit && last
              ? { reactedAt: last.reactedAt, userId: last.user.id }
              : null,
        };
      },
      { kind: target.kind, targetId: target.id },
    );
  }

  private async lockTarget(tx: Tx, target: ReactionTarget): Promise<void> {
    const tables = TABLES[target.kind];
    const locked = firstOrUndefined(
      await tx
        .select({ id: tables.target.id })
        .from(tables.target)
        .where(and(eq(tables.target.id, target.id), eq(tables.target.isDeleted, false)))
        .for('update'),
    );

    if (!locked) {
      throw new NotFoundException(tables.notFound, 'Reaction target not found', {
        kind: target.kind,
        targetId: target.id,
      });
    }
  }

  private async recount(tx: Tx, target: ReactionTarget): Promise<ReactionSummary> {
    const tables = TABLES[target.kind];
    const countRows = await tx
      .select({ reaction: tables.reactions.reaction, count: sql<number>`count(*)::int` })
      .from(tables.reactions)
      .where(eq(tables.targetColumn, target.id))
      .groupBy(tables.reactions.reaction);

    const [updated] = await tx
      .update(tables.target)
      .set({
        reactorsCount: sql`(select count(distinct ${tables.reactions.userId}) from ${tables.reactions} where ${tables.targetColumn} = ${target.id})`,
      })
      .where(eq(tables.target.id, target.id))
      .returning({ reactorsCount: tables.target.reactorsCount });

    return { counts: toCounts(countRows), reactorsCount: updated.reactorsCount };
  }
}
