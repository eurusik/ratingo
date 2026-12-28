import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, desc, eq, inArray, isNull, ne, sql, type SQL } from 'drizzle-orm';

import { MediaType } from '@/common/enums/media-type.enum';
import { firstOrUndefined } from '@/common/utils/array.utils';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import { episodeAiredBy } from '@/database/episode-airing-conditions';
import * as schema from '@/database/schema';
import { SPECIALS_SEASON_NUMBER } from '@/modules/user-media/domain/constants/episode-progress.constants';
import { ONGOING_SHOW_STATUSES } from '@/modules/user-media/domain/constants/show-status.constants';
import {
  type ActiveRewatch,
  type RewatchProgress,
} from '@/modules/user-media/domain/entities/rewatch.entity';
import {
  USER_MEDIA_STATE,
  type UserMediaState,
} from '@/modules/user-media/domain/entities/user-media-state.entity';
import {
  isWatchedShow,
  stateAfterRewatch,
} from '@/modules/user-media/domain/policies/rewatch.policy';
import {
  type EpisodeMarks,
  type EpisodeMarksOutcome,
  type IRewatchRepository,
  REWATCH_CHANGE,
  type RewatchChange,
  type RewatchOutcome,
  type StateTransition,
} from '@/modules/user-media/domain/repositories/rewatch.repository.interface';
import { type ViewingRef } from '@/modules/user-media/domain/repositories/viewing.repository.interface';

import { recordFirstViewings } from '../queries/first-viewing.sql';
import {
  type Database,
  type LibraryEntry,
  lockLibraryEntry,
  type Transaction,
} from '../queries/library-entry.query';
import {
  episodeRowAiredBy,
  episodeRowAiredByStoredTime,
  listViewedEpisodesSql,
  regularEpisodesOf,
  rewatchNumberSql,
} from '../queries/rewatch.sql';

type Rewatch = Pick<typeof schema.userViewings.$inferSelect, 'id' | 'status'>;

interface AfterRewatchRow extends Record<string, unknown> {
  show_status: string | null;
  has_first_progress: boolean;
  has_new_unwatched_episode: boolean;
}

const refused = (change: RewatchChange): RewatchOutcome => ({ change, transition: null });

const unchanged = refused(REWATCH_CHANGE.DONE);

function rewatchesOf({ userId, mediaItemId }: Pick<ViewingRef, 'userId' | 'mediaItemId'>) {
  return and(
    eq(schema.userViewings.userId, userId),
    eq(schema.userViewings.mediaItemId, mediaItemId),
    eq(schema.userViewings.isRewatch, true),
  );
}

@Injectable()
export class DrizzleRewatchRepository implements IRewatchRepository {
  private readonly logger = new Logger(DrizzleRewatchRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: Database,
  ) {}

  async findActive(
    userId: string,
    mediaItemIds: readonly string[],
  ): Promise<Map<string, ActiveRewatch>> {
    if (mediaItemIds.length === 0) return new Map();
    return withDbError(
      'find active rewatches',
      this.logger,
      async () => {
        const rows = await this.db
          .select({
            mediaItemId: schema.userViewings.mediaItemId,
            viewingId: schema.userViewings.id,
            number: rewatchNumberSql(userId, sql`${schema.userViewings}.media_item_id`),
          })
          .from(schema.userViewings)
          .where(
            and(
              eq(schema.userViewings.userId, userId),
              inArray(schema.userViewings.mediaItemId, [...mediaItemIds]),
              eq(schema.userViewings.status, 'active'),
            ),
          );
        return new Map(rows.map(({ mediaItemId, ...rewatch }) => [mediaItemId, rewatch]));
      },
      { userId, count: mediaItemIds.length },
    );
  }

  async findProgress(userId: string, showId: string, asOf: Date): Promise<RewatchProgress | null> {
    return withDbError(
      'find rewatch progress',
      this.logger,
      async () => {
        const rewatch = firstOrUndefined(
          await this.db
            .select({
              viewingId: schema.userViewings.id,
              number: rewatchNumberSql(userId, schema.userViewings.mediaItemId),
            })
            .from(schema.userViewings)
            .innerJoin(schema.shows, eq(schema.shows.mediaItemId, schema.userViewings.mediaItemId))
            .where(
              and(
                eq(schema.shows.id, showId),
                eq(schema.userViewings.userId, userId),
                eq(schema.userViewings.status, 'active'),
              ),
            ),
        );
        if (!rewatch) return null;

        const rows = await this.db
          .select({
            episodeId: schema.episodes.id,
            seasonNumber: schema.seasons.number,
            isListed: sql<boolean>`${schema.userViewingEpisodes.episodeId} IS NOT NULL`,
            isWatched: sql<boolean>`${schema.userViewingEpisodes.watchedAt} IS NOT NULL`,
          })
          .from(schema.episodes)
          .innerJoin(schema.seasons, eq(schema.seasons.id, schema.episodes.seasonId))
          .leftJoin(
            schema.userViewingEpisodes,
            and(
              eq(schema.userViewingEpisodes.episodeId, schema.episodes.id),
              eq(schema.userViewingEpisodes.viewingId, rewatch.viewingId),
            ),
          )
          .where(
            and(
              eq(schema.seasons.showId, showId),
              ne(schema.seasons.number, SPECIALS_SEASON_NUMBER),
              episodeAiredBy(asOf),
            ),
          )
          .orderBy(schema.seasons.number, schema.episodes.number);

        return {
          ...rewatch,
          episodes: rows
            .filter(({ isListed }) => isListed)
            .map(({ episodeId, seasonNumber, isWatched }) => ({
              episodeId,
              seasonNumber,
              isWatched,
            })),
          newEpisodeIds: rows.filter(({ isListed }) => !isListed).map(({ episodeId }) => episodeId),
        };
      },
      { userId, showId },
    );
  }

  async start(rewatch: ViewingRef, at: Date): Promise<RewatchOutcome> {
    return this.changeRewatch('start a rewatch', rewatch, async (tx, entry) => {
      const known = await this.findOwn(tx, rewatch);
      if (known && known.status !== 'stopped') return unchanged;
      if (await this.findActiveIn(tx, rewatch)) return refused(REWATCH_CHANGE.ANOTHER_ACTIVE);
      if (known) {
        await tx
          .update(schema.userViewings)
          .set({ status: 'active' })
          .where(eq(schema.userViewings.id, known.id));
        return this.moveTo(tx, rewatch, entry, USER_MEDIA_STATE.WATCHING);
      }
      if (!isWatchedShow(entry)) return refused(REWATCH_CHANGE.NOT_WATCHED);
      return this.startNew(tx, rewatch, entry, at);
    });
  }

  async stop(rewatch: ViewingRef, at: Date): Promise<RewatchOutcome> {
    return this.changeRewatch('stop a rewatch', rewatch, async (tx, entry) => {
      const known = await this.findOwn(tx, rewatch);
      if (!known) return refused(REWATCH_CHANGE.NOT_FOUND);
      if (known.status !== 'active') return unchanged;
      if (await this.isWatchedThrough(tx, known.id)) return this.finish(tx, rewatch, entry, at);
      await tx
        .update(schema.userViewings)
        .set({ status: 'stopped' })
        .where(eq(schema.userViewings.id, known.id));
      return this.moveAfterRewatch(tx, rewatch, entry, at);
    });
  }

  async cancel(rewatch: ViewingRef, at: Date): Promise<RewatchOutcome> {
    return this.changeRewatch('cancel a rewatch', rewatch, async (tx, entry) => {
      const known = await this.findOwn(tx, rewatch);
      if (known?.status !== 'active') return unchanged;
      const outcome = await this.moveAfterRewatch(tx, rewatch, entry, at);
      await tx.delete(schema.userViewings).where(eq(schema.userViewings.id, known.id));
      return outcome;
    });
  }

  async markWatched(marks: EpisodeMarks, at: Date): Promise<EpisodeMarksOutcome> {
    return this.changeEpisodes('mark rewatched episodes', marks, async (tx, entry) => {
      const active = await this.findActiveIn(tx, marks);
      if (!active) return { listed: [], transition: null };
      const listed = await this.listedIn(tx, active.id, marks.episodeIds);
      if (listed.length === 0) return { listed, transition: null };
      await tx
        .update(schema.userViewingEpisodes)
        .set({ watchedAt: at })
        .where(
          and(this.episodesIn(active.id, listed), isNull(schema.userViewingEpisodes.watchedAt)),
        );
      if (!(await this.isWatchedThrough(tx, active.id))) return { listed, transition: null };
      const rewatch = { ...marks, viewingId: active.id };
      return { listed, transition: (await this.finish(tx, rewatch, entry, at)).transition };
    });
  }

  async markUnwatched(marks: EpisodeMarks): Promise<EpisodeMarksOutcome> {
    return this.changeEpisodes('unmark rewatched episodes', marks, async (tx, entry) => {
      const current = (await this.findActiveIn(tx, marks)) ?? (await this.findLatest(tx, marks));
      if (!current) return { listed: [], transition: null };
      const listed = await this.listedIn(tx, current.id, marks.episodeIds);
      if (listed.length === 0) return { listed, transition: null };
      await tx
        .update(schema.userViewingEpisodes)
        .set({ watchedAt: null })
        .where(this.episodesIn(current.id, listed));
      if (current.status === 'active') return { listed, transition: null };
      await tx
        .update(schema.userViewings)
        .set({ status: 'active', watchedAt: null })
        .where(eq(schema.userViewings.id, current.id));
      if (!isWatchedShow(entry)) return { listed, transition: null };
      const reopened = await this.moveTo(tx, marks, entry, USER_MEDIA_STATE.WATCHING);
      return { listed, transition: reopened.transition };
    });
  }

  private changeRewatch(
    operation: string,
    rewatch: ViewingRef,
    change: (tx: Transaction, entry: LibraryEntry) => Promise<RewatchOutcome>,
  ): Promise<RewatchOutcome> {
    return withDbError(
      operation,
      this.logger,
      () =>
        this.db.transaction(async (tx) => {
          const entry = await lockLibraryEntry(tx, rewatch.userId, rewatch.mediaItemId);
          if (!entry) return refused(REWATCH_CHANGE.NOT_WATCHED);
          if (entry.type !== MediaType.SHOW) return refused(REWATCH_CHANGE.NOT_A_SHOW);
          return change(tx, entry);
        }),
      { ...rewatch },
    );
  }

  private changeEpisodes(
    operation: string,
    marks: EpisodeMarks,
    change: (
      tx: Transaction,
      entry: LibraryEntry,
    ) => Promise<{ listed: string[]; transition: StateTransition | null }>,
  ): Promise<EpisodeMarksOutcome> {
    const { userId, mediaItemId, episodeIds } = marks;
    const allFirstWatches = { firstWatchEpisodeIds: [...episodeIds], transition: null };
    return withDbError(
      operation,
      this.logger,
      async () => {
        if (!(await this.hasRewatch(marks))) return allFirstWatches;
        return this.db.transaction(async (tx) => {
          const entry = await lockLibraryEntry(tx, userId, mediaItemId);
          if (!entry) return allFirstWatches;
          const { listed, transition } = await change(tx, entry);
          const repeated = new Set(listed);
          return {
            firstWatchEpisodeIds: episodeIds.filter((episodeId) => !repeated.has(episodeId)),
            transition,
          };
        });
      },
      { userId, mediaItemId, count: episodeIds.length },
    );
  }

  private async hasRewatch(marks: EpisodeMarks): Promise<boolean> {
    const rows = await this.db
      .select({ id: schema.userViewings.id })
      .from(schema.userViewings)
      .where(and(rewatchesOf(marks), ne(schema.userViewings.status, 'stopped')))
      .limit(1);
    return rows.length > 0;
  }

  private async findOwn(tx: Transaction, rewatch: ViewingRef): Promise<Rewatch | undefined> {
    return this.findRewatch(
      tx,
      and(rewatchesOf(rewatch), eq(schema.userViewings.id, rewatch.viewingId)),
    );
  }

  private async findActiveIn(
    tx: Transaction,
    title: Pick<ViewingRef, 'userId' | 'mediaItemId'>,
  ): Promise<Rewatch | undefined> {
    return this.findRewatch(tx, and(rewatchesOf(title), eq(schema.userViewings.status, 'active')));
  }

  private async findLatest(
    tx: Transaction,
    title: Pick<ViewingRef, 'userId' | 'mediaItemId'>,
  ): Promise<Rewatch | undefined> {
    return this.findRewatch(
      tx,
      and(rewatchesOf(title), eq(schema.userViewings.status, 'finished')),
    );
  }

  private async findRewatch(tx: Transaction, where: SQL | undefined): Promise<Rewatch | undefined> {
    return firstOrUndefined(
      await tx
        .select({ id: schema.userViewings.id, status: schema.userViewings.status })
        .from(schema.userViewings)
        .where(where)
        .orderBy(
          desc(schema.userViewings.watchedAt),
          desc(schema.userViewings.createdAt),
          desc(schema.userViewings.id),
        )
        .limit(1),
    );
  }

  private async listedIn(
    tx: Transaction,
    viewingId: string,
    episodeIds: readonly string[],
  ): Promise<string[]> {
    const rows = await tx
      .select({ episodeId: schema.userViewingEpisodes.episodeId })
      .from(schema.userViewingEpisodes)
      .where(this.episodesIn(viewingId, episodeIds));
    return rows.map(({ episodeId }) => episodeId);
  }

  private episodesIn(viewingId: string, episodeIds: readonly string[]): SQL | undefined {
    return and(
      eq(schema.userViewingEpisodes.viewingId, viewingId),
      inArray(schema.userViewingEpisodes.episodeId, [...episodeIds]),
    );
  }

  private async isWatchedThrough(tx: Transaction, viewingId: string): Promise<boolean> {
    const row = firstOrUndefined(
      await tx
        .select({
          isDone: sql<boolean>`count(*) > 0 AND count(*) = count(${schema.userViewingEpisodes.watchedAt})`,
        })
        .from(schema.userViewingEpisodes)
        .where(eq(schema.userViewingEpisodes.viewingId, viewingId)),
    );
    return row?.isDone ?? false;
  }

  private async startNew(
    tx: Transaction,
    rewatch: ViewingRef,
    entry: LibraryEntry,
    at: Date,
  ): Promise<RewatchOutcome> {
    const { userId, mediaItemId, viewingId } = rewatch;
    const airedEpisode = await tx.execute(sql`
      SELECT 1 FROM ${regularEpisodesOf(mediaItemId)} WHERE ${episodeRowAiredBy(at)} LIMIT 1
    `);
    if (airedEpisode.length === 0) return refused(REWATCH_CHANGE.NO_EPISODES);
    await recordFirstViewings(tx, userId, [{ mediaItemId, watchedAt: null }], {
      isMarkedNow: false,
    });
    const added = await tx
      .insert(schema.userViewings)
      .values({ id: viewingId, userId, mediaItemId, isRewatch: true, status: 'active' })
      .onConflictDoNothing({ target: schema.userViewings.id })
      .returning({ id: schema.userViewings.id });
    if (added.length === 0) return refused(REWATCH_CHANGE.ID_TAKEN);
    await tx.execute(
      listViewedEpisodesSql({ viewingId, mediaItemId, airedBy: at, watchedAt: null }),
    );
    return this.moveTo(tx, rewatch, entry, USER_MEDIA_STATE.WATCHING);
  }

  private async finish(
    tx: Transaction,
    rewatch: ViewingRef,
    entry: LibraryEntry,
    at: Date,
  ): Promise<RewatchOutcome> {
    await tx
      .update(schema.userViewings)
      .set({ status: 'finished', watchedAt: at })
      .where(eq(schema.userViewings.id, rewatch.viewingId));
    await this.fillFirstProgress(tx, rewatch, at);
    return this.moveAfterRewatch(tx, rewatch, entry, at);
  }

  private async fillFirstProgress(tx: Transaction, rewatch: ViewingRef, at: Date): Promise<void> {
    const { userId, mediaItemId, viewingId } = rewatch;
    const airedByFirstViewing = episodeRowAiredByStoredTime(sql`first_viewing.watched_at`);
    await tx.execute(sql`
      INSERT INTO ${schema.userEpisodeProgress} (user_id, episode_id, watched_at, date_known)
      SELECT ${userId}::uuid, repeated.episode_id,
        COALESCE(first_viewing.watched_at, ${at.toISOString()}::timestamptz),
        COALESCE(first_viewing.date_known AND ${airedByFirstViewing}, false)
      FROM ${schema.userViewingEpisodes} repeated
      JOIN ${schema.episodes} e ON e.id = repeated.episode_id
      LEFT JOIN ${schema.userViewings} first_viewing
        ON first_viewing.user_id = ${userId}
        AND first_viewing.media_item_id = ${mediaItemId}
        AND NOT first_viewing.is_rewatch
      WHERE repeated.viewing_id = ${viewingId}
      ON CONFLICT (user_id, episode_id) DO NOTHING
    `);
  }

  private async moveAfterRewatch(
    tx: Transaction,
    { userId, mediaItemId }: ViewingRef,
    entry: LibraryEntry,
    at: Date,
  ): Promise<RewatchOutcome> {
    const seen = sql`
      SELECT 1 FROM ${schema.userEpisodeProgress} uep
      WHERE uep.user_id = ${userId} AND uep.episode_id = e.id
    `;
    const row = firstOrUndefined(
      Array.from(
        await tx.execute<AfterRewatchRow>(sql`
          SELECT
            (SELECT status FROM ${schema.shows} WHERE media_item_id = ${mediaItemId}) AS show_status,
            EXISTS (
              SELECT 1 FROM ${regularEpisodesOf(mediaItemId)} WHERE EXISTS (${seen})
            ) AS has_first_progress,
            EXISTS (
              SELECT 1 FROM ${regularEpisodesOf(mediaItemId)}
              WHERE ${episodeRowAiredBy(at)}
                AND NOT EXISTS (${seen})
                AND NOT EXISTS (
                  SELECT 1 FROM ${schema.userViewingEpisodes} repeated
                  JOIN ${schema.userViewings} rewatch ON rewatch.id = repeated.viewing_id
                  WHERE rewatch.user_id = ${userId}
                    AND rewatch.media_item_id = ${mediaItemId}
                    AND repeated.episode_id = e.id
                )
            ) AS has_new_unwatched_episode
        `),
      ),
    );
    return this.moveTo(
      tx,
      { userId, mediaItemId },
      entry,
      stateAfterRewatch({
        isOngoing: ONGOING_SHOW_STATUSES.has(row?.show_status ?? ''),
        hasFirstProgress: row?.has_first_progress ?? false,
        hasNewUnwatchedEpisode: row?.has_new_unwatched_episode ?? false,
      }),
    );
  }

  private async moveTo(
    tx: Transaction,
    { userId, mediaItemId }: Pick<ViewingRef, 'userId' | 'mediaItemId'>,
    entry: LibraryEntry,
    state: UserMediaState['state'],
  ): Promise<RewatchOutcome> {
    await tx
      .update(schema.userMediaState)
      .set({ state, stateImplied: false, updatedAt: new Date() })
      .where(
        and(
          eq(schema.userMediaState.userId, userId),
          eq(schema.userMediaState.mediaItemId, mediaItemId),
        ),
      );
    return {
      change: REWATCH_CHANGE.DONE,
      transition: entry.state === state ? null : { previous: entry.state, current: state },
    };
  }
}
