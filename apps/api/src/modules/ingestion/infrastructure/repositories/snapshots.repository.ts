import { Injectable, Inject, Logger } from '@nestjs/common';

import { sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import {
  type ISnapshotsRepository,
  type SnapshotUpsertData,
} from '@/modules/ingestion/domain/repositories/snapshots.repository.interface';

/**
 * Drizzle implementation of ISnapshotsRepository.
 */
@Injectable()
export class SnapshotsRepository implements ISnapshotsRepository {
  private readonly logger = new Logger(SnapshotsRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  /**
   * @inheritdoc
   */
  async bulkUpsertSnapshots(data: SnapshotUpsertData[]): Promise<void> {
    if (data.length === 0) return;
    return withDbError(
      'bulk upsert snapshots',
      this.logger,
      () => {
        const values = data.map((d) => ({
          mediaItemId: d.mediaItemId,
          snapshotDate: d.snapshotDate,
          totalWatchers: d.totalWatchers,
          region: d.region,
        }));

        return this.db
          .insert(schema.mediaWatchersSnapshots)
          .values(values)
          .onConflictDoUpdate({
            target: [
              schema.mediaWatchersSnapshots.mediaItemId,
              schema.mediaWatchersSnapshots.snapshotDate,
              schema.mediaWatchersSnapshots.region,
            ],
            set: {
              totalWatchers: sql`excluded.total_watchers`,
            },
          })
          .then(() => undefined);
      },
      { count: data.length },
    );
  }

  deleteSupersededWithinWeeksBefore(before: Date, limit: number): Promise<number> {
    const snapshots = schema.mediaWatchersSnapshots;
    return withDbError(
      'delete watcher snapshots a later one of the same week replaces',
      this.logger,
      async () => {
        const deleted = await this.db.execute(sql`
          DELETE FROM ${snapshots}
          WHERE id IN (
            SELECT old.id FROM (
              SELECT id, snapshot_date,
                max(snapshot_date) OVER (
                  PARTITION BY media_item_id, region, date_trunc('week', snapshot_date)
                ) AS week_last
              FROM ${snapshots}
              WHERE snapshot_date < ${before.toISOString()}::timestamp
            ) AS old
            WHERE old.snapshot_date < old.week_last
            LIMIT ${limit}
          )
        `);
        return deleted.count;
      },
      { before: before.toISOString(), limit },
    );
  }
}
