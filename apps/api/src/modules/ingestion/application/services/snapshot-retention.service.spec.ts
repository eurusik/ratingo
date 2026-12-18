import { Logger } from '@nestjs/common';

import { addUtcDays, utcDateFromDayId } from '@/common/utils/date.util';
import { SNAPSHOT_RETENTION } from '@/modules/ingestion/domain/constants/snapshot-retention.constants';

import { SnapshotRetentionService } from './snapshot-retention.service';

const TODAY = utcDateFromDayId('20261217');

describe('SnapshotRetentionService', () => {
  const setup = () => {
    const snapshots = { deleteSupersededWithinWeeksBefore: jest.fn().mockResolvedValue(0) };
    const metrics = { recordDeleted: jest.fn(), recordFailure: jest.fn() };
    return { snapshots, metrics, service: new SnapshotRetentionService(snapshots, metrics) };
  };

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });
  afterEach(() => jest.restoreAllMocks());

  it('keeps every day of the daily window and thins older weeks in batches', async () => {
    const { snapshots, metrics, service } = setup();
    snapshots.deleteSupersededWithinWeeksBefore
      .mockResolvedValueOnce(SNAPSHOT_RETENTION.DELETE_BATCH_SIZE)
      .mockResolvedValueOnce(17);

    await service.keepWeeklyBeyondDailyWindow(TODAY);

    expect(snapshots.deleteSupersededWithinWeeksBefore.mock.calls).toEqual([
      [
        addUtcDays(TODAY, -SNAPSHOT_RETENTION.DAILY_RETENTION_DAYS),
        SNAPSHOT_RETENTION.DELETE_BATCH_SIZE,
      ],
      [
        addUtcDays(TODAY, -SNAPSHOT_RETENTION.DAILY_RETENTION_DAYS),
        SNAPSHOT_RETENTION.DELETE_BATCH_SIZE,
      ],
    ]);
    expect(metrics.recordDeleted.mock.calls.flat()).toEqual([
      SNAPSHOT_RETENTION.DELETE_BATCH_SIZE,
      17,
    ]);
    expect(Logger.prototype.log).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'ingestion.snapshots.retention_applied',
        deleted: SNAPSHOT_RETENTION.DELETE_BATCH_SIZE + 17,
      }),
    );
  });

  it('counts and logs a failure without failing the snapshot run', async () => {
    const { snapshots, metrics, service } = setup();
    snapshots.deleteSupersededWithinWeeksBefore
      .mockResolvedValueOnce(SNAPSHOT_RETENTION.DELETE_BATCH_SIZE)
      .mockRejectedValueOnce(new Error('db down'));

    await expect(service.keepWeeklyBeyondDailyWindow(TODAY)).resolves.toBeUndefined();
    expect(metrics.recordFailure).toHaveBeenCalledTimes(1);
    expect(Logger.prototype.warn).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'ingestion.snapshots.retention_failed',
        deleted: SNAPSHOT_RETENTION.DELETE_BATCH_SIZE,
      }),
    );
  });
});
