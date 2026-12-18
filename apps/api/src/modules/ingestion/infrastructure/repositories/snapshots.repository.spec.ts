import { type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import { DatabaseException } from '@/common/exceptions';

import { SnapshotsRepository } from './snapshots.repository';

describe('SnapshotsRepository', () => {
  describe('deleteSupersededWithinWeeksBefore', () => {
    const before = new Date('2026-06-19T00:00:00.000Z');

    it('deletes one batch of old snapshots that a later one of the same title, region and week replaces', async () => {
      const execute = jest.fn().mockResolvedValue({ count: 42 });

      const deleted = await new SnapshotsRepository({
        execute,
      } as never).deleteSupersededWithinWeeksBefore(before, 5000);

      expect(deleted).toBe(42);
      const { sql, params } = new PgDialect().sqlToQuery(execute.mock.calls[0][0] as SQL);
      const text = sql.replace(/\s+/g, ' ');
      expect(text).toContain(
        "PARTITION BY media_item_id, region, date_trunc('week', snapshot_date)",
      );
      expect(text).toContain('WHERE snapshot_date < $1::timestamp');
      expect(text).toContain('WHERE old.snapshot_date < old.week_last LIMIT $2');
      expect(params).toEqual([before.toISOString(), 5000]);
    });

    it('wraps database failures', async () => {
      const execute = jest.fn().mockRejectedValue(new Error('boom'));

      await expect(
        new SnapshotsRepository({ execute } as never).deleteSupersededWithinWeeksBefore(before, 10),
      ).rejects.toThrow(DatabaseException);
    });
  });
});
