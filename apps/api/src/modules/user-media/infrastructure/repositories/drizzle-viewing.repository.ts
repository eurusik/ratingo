import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, asc, desc, eq, isNull, ne, or, sql, type SQL } from 'drizzle-orm';

import { MediaType } from '@/common/enums/media-type.enum';
import { firstOrUndefined } from '@/common/utils/array.utils';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import {
  type ScopedTitleSearch,
  scopedTitleSearch,
  titleSearchMatchedName,
  titleSearchOrder,
  titleSearchRelevance,
} from '@/modules/shared/title-search';
import { USER_MEDIA_STATE } from '@/modules/user-media/domain/entities/user-media-state.entity';
import {
  type Viewing,
  type ViewingHistoryItem,
} from '@/modules/user-media/domain/entities/viewing.entity';
import { isWatchedMovie } from '@/modules/user-media/domain/policies/watched-movie.policy';
import {
  type IViewingRepository,
  type NewViewing,
  VIEWING_CHANGE,
  type ViewingAt,
  type ViewingChange,
  type ViewingHistoryFilters,
  type ViewingRef,
} from '@/modules/user-media/domain/repositories/viewing.repository.interface';

import { toMediaSummary } from '../mappers/media-summary.mapper';
import {
  type Database,
  type LibraryEntry,
  lockLibraryEntry,
  type Transaction,
} from '../queries/library-entry.query';
import { isRewatchedShowSql, listViewedEpisodesSql } from '../queries/rewatch.sql';
import { mediaSummaryColumns } from '../queries/user-media-summary.sql';

const FINISHED = 'finished';

const historyFrom = sql`${schema.userViewings}
  INNER JOIN ${schema.userMediaState}
    ON ${schema.userMediaState.userId} = ${schema.userViewings.userId}
    AND ${schema.userMediaState.mediaItemId} = ${schema.userViewings.mediaItemId}
  INNER JOIN ${schema.mediaItems} ON ${schema.mediaItems.id} = ${schema.userViewings.mediaItemId}`;

const viewingNumber = sql<number>`(row_number() OVER (
  PARTITION BY ${schema.userViewings.userId}, ${schema.userViewings.mediaItemId}
  ORDER BY ${schema.userViewings.isRewatch}, ${schema.userViewings.watchedAt}, ${schema.userViewings.createdAt}, ${schema.userViewings.id}
))::int`;

const viewingColumns = {
  id: schema.userViewings.id,
  number: viewingNumber.as('viewing_number'),
  watchedAt: schema.userViewings.watchedAt,
  dateKnown: schema.userViewings.dateKnown,
};

const newestFirst = [
  desc(schema.userViewings.watchedAt),
  desc(schema.userViewings.createdAt),
  desc(schema.userViewings.id),
];

const oldestFirst = [
  asc(schema.userViewings.watchedAt),
  asc(schema.userViewings.createdAt),
  asc(schema.userViewings.id),
];

const sharesEntry = and(
  eq(schema.userMediaState.userId, schema.userViewings.userId),
  eq(schema.userMediaState.mediaItemId, schema.userViewings.mediaItemId),
);

function finishedViewingsOf(userId: string, mediaItemId: string): SQL | undefined {
  return and(
    eq(schema.userViewings.userId, userId),
    eq(schema.userViewings.mediaItemId, mediaItemId),
    eq(schema.userViewings.status, FINISHED),
  );
}

function historyScope(userId: string, type: MediaType | undefined): SQL | undefined {
  return and(
    eq(schema.userViewings.userId, userId),
    eq(schema.userViewings.status, FINISHED),
    or(eq(schema.userMediaState.state, USER_MEDIA_STATE.COMPLETED), isRewatchedShowSql()),
    isNull(schema.mediaItems.deletedAt),
    type ? eq(schema.mediaItems.type, type) : undefined,
  );
}

function toViewing(row: {
  id: string;
  number: number;
  watchedAt: Date | null;
  dateKnown: boolean;
}): Viewing[] {
  const { id, number, watchedAt, dateKnown } = row;
  return watchedAt === null ? [] : [{ id, number, watchedAt, dateKnown }];
}

@Injectable()
export class DrizzleViewingRepository implements IViewingRepository {
  private readonly logger = new Logger(DrizzleViewingRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: Database,
  ) {}

  async listForTitle(userId: string, mediaItemId: string): Promise<Viewing[]> {
    return withDbError(
      'list viewings of a title',
      this.logger,
      async () => {
        const rows = await this.db
          .select(viewingColumns)
          .from(schema.userViewings)
          .where(finishedViewingsOf(userId, mediaItemId))
          .orderBy(desc(viewingColumns.number));
        return rows.flatMap(toViewing);
      },
      { userId, mediaItemId },
    );
  }

  async add(viewing: NewViewing): Promise<ViewingChange> {
    return this.changeViewings('add a viewing', viewing, async (tx, entry) => {
      if (!entry) return VIEWING_CHANGE.NOT_WATCHED;
      return entry.type === MediaType.SHOW
        ? this.addToShow(tx, viewing)
        : this.addToMovie(tx, viewing, entry);
    });
  }

  async changeDate(viewing: ViewingAt): Promise<ViewingChange> {
    const { userId, mediaItemId, viewingId, watchedAt } = viewing;
    return this.changeViewings('change the date of a viewing', viewing, async (tx) => {
      const changed = await tx
        .update(schema.userViewings)
        .set({ watchedAt, dateKnown: true })
        .where(and(finishedViewingsOf(userId, mediaItemId), eq(schema.userViewings.id, viewingId)))
        .returning({ id: schema.userViewings.id });
      return changed.length > 0 ? VIEWING_CHANGE.DONE : VIEWING_CHANGE.NOT_FOUND;
    });
  }

  async remove(viewing: ViewingRef): Promise<ViewingChange> {
    const { userId, mediaItemId, viewingId } = viewing;
    return this.changeViewings('remove a viewing', viewing, async (tx, entry) => {
      const known = await this.findFinished(tx, viewing);
      if (!known) return VIEWING_CHANGE.DONE;
      const canRemove =
        entry?.type === MediaType.SHOW
          ? known.isRewatch
          : await this.hasOtherViewing(tx, userId, mediaItemId, viewingId);
      if (!canRemove) return VIEWING_CHANGE.LAST_VIEWING;
      await tx.delete(schema.userViewings).where(eq(schema.userViewings.id, viewingId));
      return VIEWING_CHANGE.DONE;
    });
  }

  async listHistory(
    userId: string,
    limit: number,
    offset: number,
    filters: ViewingHistoryFilters,
  ): Promise<ViewingHistoryItem[]> {
    return withDbError(
      'list viewing history',
      this.logger,
      async () => {
        const { where, effectiveSearch } = await this.historyWhere(userId, filters);
        const rows = await this.db
          .select({
            viewing: viewingColumns,
            state: schema.userMediaState.state,
            rating: schema.userMediaState.rating,
            media: mediaSummaryColumns,
            matchedAlternativeTitle: titleSearchMatchedName(effectiveSearch),
            searchRelevance: titleSearchRelevance(effectiveSearch),
          })
          .from(schema.userViewings)
          .innerJoin(schema.userMediaState, sharesEntry)
          .innerJoin(schema.mediaItems, eq(schema.mediaItems.id, schema.userViewings.mediaItemId))
          .leftJoin(schema.mediaStats, eq(schema.mediaStats.mediaItemId, schema.mediaItems.id))
          .where(where)
          .orderBy(...(effectiveSearch ? titleSearchOrder() : []), ...newestFirst)
          .limit(limit)
          .offset(offset);

        return rows.flatMap((row) =>
          toViewing(row.viewing).map((viewing) => ({
            viewing,
            mediaItemId: row.media.id,
            state: row.state,
            rating: row.rating,
            mediaSummary: {
              ...toMediaSummary(row.media),
              ...(effectiveSearch && {
                matchedAlternativeTitle: row.matchedAlternativeTitle,
                searchRelevance: row.searchRelevance === null ? null : Number(row.searchRelevance),
              }),
            },
          })),
        );
      },
      { userId },
    );
  }

  async countHistory(userId: string, filters: ViewingHistoryFilters): Promise<number> {
    return withDbError(
      'count viewing history',
      this.logger,
      async () => {
        const { where } = await this.historyWhere(userId, filters);
        const row = firstOrUndefined(
          await this.db
            .select({ count: sql<number>`count(*)::int` })
            .from(schema.userViewings)
            .innerJoin(schema.userMediaState, sharesEntry)
            .innerJoin(schema.mediaItems, eq(schema.mediaItems.id, schema.userViewings.mediaItemId))
            .where(where),
        );
        return row?.count ?? 0;
      },
      { userId },
    );
  }

  private historyWhere(
    userId: string,
    { type, search }: ViewingHistoryFilters,
  ): Promise<ScopedTitleSearch> {
    return scopedTitleSearch(
      this.db,
      { from: historyFrom, where: historyScope(userId, type) },
      search,
    );
  }

  private changeViewings(
    operation: string,
    viewing: ViewingRef,
    change: (tx: Transaction, entry: LibraryEntry | undefined) => Promise<ViewingChange>,
  ): Promise<ViewingChange> {
    const { userId, mediaItemId } = viewing;
    return withDbError(
      operation,
      this.logger,
      () =>
        this.db.transaction(async (tx) => {
          const entry = await lockLibraryEntry(tx, userId, mediaItemId);
          const outcome = await change(tx, entry);
          if (outcome === VIEWING_CHANGE.DONE && entry?.type === MediaType.MOVIE) {
            await this.makeEarliestFirst(tx, userId, mediaItemId);
          }
          return outcome;
        }),
      { ...viewing },
    );
  }

  private async addToMovie(
    tx: Transaction,
    viewing: NewViewing,
    entry: LibraryEntry,
  ): Promise<ViewingChange> {
    if (!isWatchedMovie(entry)) return VIEWING_CHANGE.NOT_WATCHED;
    if (await this.insertRepeat(tx, viewing)) return VIEWING_CHANGE.DONE;
    return this.repeated(tx, viewing);
  }

  private async addToShow(tx: Transaction, viewing: NewViewing): Promise<ViewingChange> {
    const { userId, mediaItemId, viewingId, watchedAt, isPast } = viewing;
    if (!isPast) return VIEWING_CHANGE.NOT_A_MOVIE;
    if (!(await this.hasOtherViewing(tx, userId, mediaItemId, viewingId))) {
      return VIEWING_CHANGE.NOT_WATCHED;
    }
    if (!(await this.insertRepeat(tx, viewing))) return this.repeated(tx, viewing);
    await tx.execute(
      listViewedEpisodesSql({ viewingId, mediaItemId, airedBy: watchedAt, watchedAt }),
    );
    return VIEWING_CHANGE.DONE;
  }

  private async insertRepeat(tx: Transaction, viewing: NewViewing): Promise<boolean> {
    const { userId, mediaItemId, viewingId, watchedAt, dateKnown } = viewing;
    const added = await tx
      .insert(schema.userViewings)
      .values({ id: viewingId, userId, mediaItemId, isRewatch: true, watchedAt, dateKnown })
      .onConflictDoNothing({ target: schema.userViewings.id })
      .returning({ id: schema.userViewings.id });
    return added.length > 0;
  }

  private async repeated(tx: Transaction, viewing: ViewingRef): Promise<ViewingChange> {
    return (await this.findFinished(tx, viewing)) ? VIEWING_CHANGE.DONE : VIEWING_CHANGE.ID_TAKEN;
  }

  private async findFinished(
    tx: Transaction,
    { userId, mediaItemId, viewingId }: ViewingRef,
  ): Promise<{ isRewatch: boolean } | undefined> {
    return firstOrUndefined(
      await tx
        .select({ isRewatch: schema.userViewings.isRewatch })
        .from(schema.userViewings)
        .where(and(finishedViewingsOf(userId, mediaItemId), eq(schema.userViewings.id, viewingId))),
    );
  }

  private async hasOtherViewing(
    tx: Transaction,
    userId: string,
    mediaItemId: string,
    viewingId: string,
  ): Promise<boolean> {
    const others = await tx
      .select({ id: schema.userViewings.id })
      .from(schema.userViewings)
      .where(and(finishedViewingsOf(userId, mediaItemId), ne(schema.userViewings.id, viewingId)))
      .limit(1);
    return others.length > 0;
  }

  private async makeEarliestFirst(
    tx: Transaction,
    userId: string,
    mediaItemId: string,
  ): Promise<void> {
    const earliest = firstOrUndefined(
      await tx
        .select({ id: schema.userViewings.id, isRewatch: schema.userViewings.isRewatch })
        .from(schema.userViewings)
        .where(finishedViewingsOf(userId, mediaItemId))
        .orderBy(...oldestFirst)
        .limit(1),
    );
    if (!earliest?.isRewatch) return;
    await tx
      .update(schema.userViewings)
      .set({ isRewatch: true })
      .where(
        and(
          eq(schema.userViewings.userId, userId),
          eq(schema.userViewings.mediaItemId, mediaItemId),
          eq(schema.userViewings.isRewatch, false),
        ),
      );
    await tx
      .update(schema.userViewings)
      .set({ isRewatch: false })
      .where(eq(schema.userViewings.id, earliest.id));
  }
}
