import { NIGHTLY_INTERVAL_MS } from '../domain/backup';
import { backupDepsAt } from '../test-support/backup-fakes';

import { backUpBeforeMigrations, takeBackup, takeNightlyBackupIfDue } from './take-backup';

const NOW = new Date('2026-12-01T03:00:00Z');
const migrations = (applied: number, available: number) => ({
  applied: jest.fn().mockResolvedValue(applied),
  available: jest.fn().mockResolvedValue(available),
});

describe('takeBackup', () => {
  it('dumps the database into a file named after the reason and the time', async () => {
    const deps = backupDepsAt(NOW);

    const { backup, removed } = await takeBackup(deps, 'manual');

    expect(backup.name).toBe('ratingo-manual-20261201-030000.dump');
    expect(deps.database.dumpTo).toHaveBeenCalledWith(`${backup.path}.partial`);
    expect(removed).toEqual([]);
  });

  it('adds the uploaded pictures to a backup made to be taken away', async () => {
    const deps = backupDepsAt(NOW);
    const order: string[] = [];
    deps.database.dumpTo.mockImplementation(async () => void order.push('dump'));
    deps.pictures.addTo.mockImplementation(async () => void order.push('pictures'));

    const { backup } = await takeBackup(deps, 'manual');

    expect(order).toEqual(['dump', 'pictures']);
    expect(deps.pictures.addTo).toHaveBeenCalledWith(`${backup.path}.partial`);
  });

  it.each(['nightly', 'before-update', 'before-restore'] as const)(
    'does not copy the pictures into a %s backup, they stay on the same disk',
    async (reason) => {
      const deps = backupDepsAt(NOW);

      await takeBackup(deps, reason);

      expect(deps.pictures.addTo).not.toHaveBeenCalled();
    },
  );

  it('removes the oldest nightly backups beyond the ones it keeps', async () => {
    const deps = backupDepsAt(NOW, 2);
    deps.archive.seed('ratingo-nightly-20261128-030000.dump');
    deps.archive.seed('ratingo-nightly-20261129-030000.dump');
    deps.archive.seed('ratingo-nightly-20261130-030000.dump');
    deps.archive.seed('ratingo-manual-20200101-000000.dump');

    const { removed } = await takeBackup(deps, 'nightly');

    expect(removed.sort()).toEqual([
      'ratingo-nightly-20261128-030000.dump',
      'ratingo-nightly-20261129-030000.dump',
    ]);
    expect(deps.archive.names()).toEqual([
      'ratingo-manual-20200101-000000.dump',
      'ratingo-nightly-20261130-030000.dump',
      'ratingo-nightly-20261201-030000.dump',
    ]);
  });

  it('keeps every older backup when the dump fails', async () => {
    const deps = backupDepsAt(NOW, 1);
    deps.archive.seed('ratingo-nightly-20261130-030000.dump');
    deps.database.dumpTo.mockRejectedValue(new Error('disk full'));

    await expect(takeBackup(deps, 'nightly')).rejects.toThrow('disk full');
    expect(deps.archive.names()).toEqual(['ratingo-nightly-20261130-030000.dump']);
  });

  it('never rotates away a backup that is waiting to be restored', async () => {
    const deps = backupDepsAt(NOW, 1);
    deps.archive.seed('ratingo-nightly-20261129-030000.dump');
    deps.archive.seed('ratingo-nightly-20261130-030000.dump');
    deps.requests.requested = 'ratingo-nightly-20261129-030000.dump';

    const { removed } = await takeBackup(deps, 'nightly');

    expect(removed).toEqual(['ratingo-nightly-20261130-030000.dump']);
    expect(deps.archive.names()).toContain('ratingo-nightly-20261129-030000.dump');
  });

  it('still hands back the new backup when older ones cannot be removed', async () => {
    const deps = backupDepsAt(NOW, 0);
    deps.archive.seed('ratingo-nightly-20261130-030000.dump');
    const denied = new Error('EACCES');
    deps.archive.remove = jest.fn().mockRejectedValue(denied);

    const taken = await takeBackup(deps, 'nightly');

    expect(taken).toMatchObject({
      backup: { name: 'ratingo-nightly-20261201-030000.dump' },
      removed: [],
      rotationFailure: denied,
    });
  });

  it('does not remove the backup it has just made, even when it keeps none', async () => {
    const deps = backupDepsAt(NOW, 0);

    const { backup, removed } = await takeBackup(deps, 'nightly');

    expect(removed).toEqual([]);
    expect(deps.archive.names()).toEqual([backup.name]);
  });
});

describe('takeNightlyBackupIfDue', () => {
  it('takes one when the last backup is a day old', async () => {
    const deps = backupDepsAt(new Date(NOW.getTime() + NIGHTLY_INTERVAL_MS));
    deps.archive.seed('ratingo-nightly-20261201-030000.dump');

    expect((await takeNightlyBackupIfDue(deps))?.backup.reason).toBe('nightly');
  });

  it('waits when a backup was taken today', async () => {
    const deps = backupDepsAt(new Date(NOW.getTime() + NIGHTLY_INTERVAL_MS - 1));
    deps.archive.seed('ratingo-before-update-20261201-030000.dump');

    expect(await takeNightlyBackupIfDue(deps)).toBeNull();
    expect(deps.database.dumpTo).not.toHaveBeenCalled();
  });

  it('is off when no nightly backups are kept', async () => {
    const deps = backupDepsAt(NOW, 0);

    expect(await takeNightlyBackupIfDue(deps)).toBeNull();
    expect(deps.database.dumpTo).not.toHaveBeenCalled();
  });
});

describe('backUpBeforeMigrations', () => {
  it('saves the data when the new image brings migrations', async () => {
    const deps = backupDepsAt(NOW);

    const taken = await backUpBeforeMigrations(deps, migrations(46, 47));

    expect(taken?.backup.name).toBe('ratingo-before-update-20261201-030000.dump');
  });

  it.each([
    ['a new install with an empty database', 0, 47],
    ['a start with nothing to migrate', 47, 47],
    ['an older image than the data', 48, 47],
  ])('does nothing on %s', async (_case, applied, available) => {
    const deps = backupDepsAt(NOW);

    expect(await backUpBeforeMigrations(deps, migrations(applied, available))).toBeNull();
    expect(deps.database.dumpTo).not.toHaveBeenCalled();
  });
});
