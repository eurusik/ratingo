import { silentLogger } from '../test-support/testing';

import { BackupSchedule } from './backup-schedule';

describe('BackupSchedule', () => {
  const taken = {
    backup: {
      name: 'ratingo-nightly-20261201-030000.dump',
      reason: 'nightly' as const,
      takenAt: new Date(0),
      path: '/data/backups/ratingo-nightly-20261201-030000.dump',
      bytes: 2_048,
    },
    removed: ['old.dump'],
  };

  it('logs a backup it took and says nothing when none was due', async () => {
    const logger = silentLogger();
    const takeIfDue = jest.fn().mockResolvedValueOnce(taken).mockResolvedValueOnce(null);
    const schedule = new BackupSchedule(takeIfDue, logger);

    await schedule.check();
    await schedule.check();

    expect(logger.info).toHaveBeenCalledTimes(1);
    expect(logger.info).toHaveBeenCalledWith('backup.taken', {
      backup: taken.backup.name,
      reason: 'nightly',
      bytes: 2_048,
      removed: 1,
    });
  });

  it('reports the first failure as an error, the next ones as warnings, and starts over after a success', async () => {
    const logger = silentLogger();
    const failure = new Error('pg_dump exited with 1');
    const takeIfDue = jest
      .fn()
      .mockRejectedValueOnce(failure)
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce(taken)
      .mockRejectedValueOnce(failure);
    const schedule = new BackupSchedule(takeIfDue, logger);

    await schedule.check();
    await schedule.check();
    await schedule.check();
    await schedule.check();

    expect(logger.error).toHaveBeenCalledTimes(2);
    expect(logger.error).toHaveBeenCalledWith('backup.failed', failure);
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith('backup.still_failing', {
      failures_in_a_row: 2,
      reason: 'pg_dump exited with 1',
    });
    expect(logger.info).toHaveBeenCalledTimes(1);
  });

  it('says so when the backup is saved but older ones could not be removed', async () => {
    const logger = silentLogger();
    const takeIfDue = jest
      .fn()
      .mockResolvedValue({ ...taken, removed: [], rotationFailure: new Error('EACCES') });

    await new BackupSchedule(takeIfDue, logger).check();

    expect(logger.info).toHaveBeenCalledWith(
      'backup.taken',
      expect.objectContaining({ removed: 0 }),
    );
    expect(logger.warn).toHaveBeenCalledWith(
      'backup.rotation_failed',
      expect.objectContaining({ reason: 'EACCES' }),
    );
  });

  it('does not start a second backup while one is still running', async () => {
    let finish: (value: null) => void = () => undefined;
    const takeIfDue = jest.fn(() => new Promise<null>((resolve) => (finish = resolve)));
    const schedule = new BackupSchedule(takeIfDue, silentLogger());

    const first = schedule.check();
    await schedule.check();
    finish(null);
    await first;

    expect(takeIfDue).toHaveBeenCalledTimes(1);
  });

  it('does not report a dump that a shutdown cut short', async () => {
    const logger = silentLogger();
    let fail: (error: Error) => void = () => undefined;
    const takeIfDue = jest.fn(() => new Promise<null>((_resolve, reject) => (fail = reject)));
    const schedule = new BackupSchedule(takeIfDue, logger);

    const running = schedule.check();
    schedule.stop();
    fail(new Error('pg_dump exited with SIGTERM'));
    await running;
    await schedule.check();

    expect(logger.error).not.toHaveBeenCalled();
    expect(takeIfDue).toHaveBeenCalledTimes(1);
  });

  it('checks once on start, then on every interval, until stopped', async () => {
    jest.useFakeTimers();
    try {
      const takeIfDue = jest.fn().mockResolvedValue(null);
      const schedule = new BackupSchedule(takeIfDue, silentLogger(), 1_000);

      schedule.start();
      schedule.start();
      await jest.advanceTimersByTimeAsync(2_500);
      schedule.stop();
      await jest.advanceTimersByTimeAsync(5_000);

      expect(takeIfDue).toHaveBeenCalledTimes(3);
    } finally {
      jest.useRealTimers();
    }
  });
});
