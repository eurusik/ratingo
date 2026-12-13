import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, eq, inArray, sql } from 'drizzle-orm';

import { NotFoundException } from '@/common/exceptions/not-found.exception';
import { firstOrUndefined } from '@/common/utils/array.utils';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import type { ReactionType } from '@/modules/reviews/domain/constants/review.constants';
import {
  emptyReactionCounts,
  type ListReactorsQuery,
  type ReactionCounts,
  type ReactionSummary,
  type ReactionTarget,
  type ReactionTargetKind,
  type ReactorsPage,
} from '@/modules/reviews/domain/entities/review-reaction.entity';
import type { IReviewReactionRepository } from '@/modules/reviews/domain/repositories/review-reaction.repository.interface';

import { isReactionType } from '../mappers/reactor-row.mapper';
import { ReviewReactorsQuery } from '../queries/review-reactors.query';

import { REACTION_TABLES, type ReactionsDb, type ReactionsTx } from './reaction-tables';

interface ReactionCountRow {
  targetId: string;
  reaction: string;
  count: number;
}

function countsFrom(rows: ReactionCountRow[], targetId: string): ReactionCounts {
  const counts = emptyReactionCounts();
  for (const row of rows) {
    if (row.targetId === targetId && isReactionType(row.reaction)) {
      counts[row.reaction] = Number(row.count);
    }
  }
  return counts;
}

@Injectable()
export class DrizzleReviewReactionRepository implements IReviewReactionRepository {
  private readonly logger = new Logger(DrizzleReviewReactionRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: ReactionsDb,
    private readonly reactorsQuery: ReviewReactorsQuery,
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
          await REACTION_TABLES[target.kind].insert(tx, target.id, userId, reaction);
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
          const tables = REACTION_TABLES[target.kind];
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
    const tables = REACTION_TABLES[kind];

    return withDbError(
      'reaction summaries',
      this.logger,
      async () => {
        const [countRows, reactorRows] = await Promise.all([
          this.countByReaction(this.db, kind, ids),
          this.db
            .select({
              targetId: tables.targetColumn,
              reactors: sql<number>`count(distinct ${tables.reactions.userId})::int`,
            })
            .from(tables.reactions)
            .where(inArray(tables.targetColumn, ids))
            .groupBy(tables.targetColumn),
        ]);

        return new Map(
          reactorRows.map((row) => [
            row.targetId,
            { counts: countsFrom(countRows, row.targetId), reactorsCount: Number(row.reactors) },
          ]),
        );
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
    const tables = REACTION_TABLES[kind];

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
          result.set(row.targetId, [...(result.get(row.targetId) ?? []), row.reaction]);
        }
        return result;
      },
      { kind, ids: ids.length },
    );
  }

  async listReactors(target: ReactionTarget, query: ListReactorsQuery): Promise<ReactorsPage> {
    return withDbError(
      'list reactors',
      this.logger,
      async () => {
        const [countRows, slice] = await Promise.all([
          this.countByReaction(this.db, target.kind, [target.id]),
          this.reactorsQuery.execute(target, query),
        ]);
        return { counts: countsFrom(countRows, target.id), ...slice };
      },
      { kind: target.kind, targetId: target.id },
    );
  }

  private countByReaction(
    executor: ReactionsDb | ReactionsTx,
    kind: ReactionTargetKind,
    ids: string[],
  ): Promise<ReactionCountRow[]> {
    const tables = REACTION_TABLES[kind];
    return executor
      .select({
        targetId: tables.targetColumn,
        reaction: tables.reactions.reaction,
        count: sql<number>`count(*)::int`,
      })
      .from(tables.reactions)
      .where(inArray(tables.targetColumn, ids))
      .groupBy(tables.targetColumn, tables.reactions.reaction);
  }

  private async lockTarget(tx: ReactionsTx, target: ReactionTarget): Promise<void> {
    const tables = REACTION_TABLES[target.kind];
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

  private async recount(tx: ReactionsTx, target: ReactionTarget): Promise<ReactionSummary> {
    const tables = REACTION_TABLES[target.kind];
    const countRows = await this.countByReaction(tx, target.kind, [target.id]);

    const [updated] = await tx
      .update(tables.target)
      .set({
        reactorsCount: sql`(select count(distinct ${tables.reactions.userId}) from ${tables.reactions} where ${tables.targetColumn} = ${target.id})`,
      })
      .where(eq(tables.target.id, target.id))
      .returning({ reactorsCount: tables.target.reactorsCount });

    return { counts: countsFrom(countRows, target.id), reactorsCount: updated.reactorsCount };
  }
}
