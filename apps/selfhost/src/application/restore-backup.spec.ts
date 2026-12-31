import { backupDepsAt } from '../test-support/backup-fakes';

import { applyRequestedRestore, requestRestore, UnknownBackupError } from './restore-backup';

const NOW = new Date('2026-12-01T03:00:00Z');
const SAVED = 'ratingo-manual-20261130-120000.dump';

describe('requestRestore', () => {
  it('remembers the backup for the next start once Postgres can read it', async () => {
    const deps = backupDepsAt(NOW);
    deps.archive.seed(SAVED);

    const backup = await requestRestore(deps, SAVED);

    expect(deps.database.assertReadable).toHaveBeenCalledWith(backup.path);
    expect(deps.requests.requested).toBe(SAVED);
  });

  it('refuses a name that is not in the backups folder', async () => {
    const deps = backupDepsAt(NOW);

    await expect(requestRestore(deps, 'nope.dump')).rejects.toThrow(UnknownBackupError);
    expect(deps.requests.requested).toBeNull();
  });

  it('refuses a file Postgres cannot read and asks for nothing', async () => {
    const deps = backupDepsAt(NOW);
    deps.archive.seed('holiday-photos.dump');
    deps.database.assertReadable.mockRejectedValue(new Error('not a backup'));

    await expect(requestRestore(deps, 'holiday-photos.dump')).rejects.toThrow('not a backup');
    expect(deps.requests.requested).toBeNull();
  });
});

describe('applyRequestedRestore', () => {
  it('does nothing when no restore was asked for', async () => {
    const deps = backupDepsAt(NOW);

    expect(await applyRequestedRestore(deps)).toEqual({ status: 'none' });
    expect(deps.database.replaceWith).not.toHaveBeenCalled();
  });

  it('saves the current data, then replaces it, and forgets the request', async () => {
    const deps = backupDepsAt(NOW);
    deps.archive.seed(SAVED);
    deps.requests.requested = SAVED;
    const order: string[] = [];
    deps.database.dumpTo.mockImplementation(async () => void order.push('dump'));
    deps.pictures.bringBackFrom.mockImplementation(async () => void order.push('pictures'));
    deps.database.replaceWith.mockImplementation(async () => void order.push('replace'));

    const outcome = await applyRequestedRestore(deps);

    expect(order).toEqual(['dump', 'pictures', 'replace']);
    expect(outcome).toMatchObject({
      status: 'restored',
      from: { name: SAVED },
      previous: { name: 'ratingo-before-restore-20261201-030000.dump' },
    });
    expect(deps.database.replaceWith).toHaveBeenCalledWith(`/backups/${SAVED}`);
    expect(deps.requests.requested).toBeNull();
  });

  it('leaves the data alone when the pictures cannot be unpacked', async () => {
    const deps = backupDepsAt(NOW);
    deps.archive.seed(SAVED);
    deps.requests.requested = SAVED;
    deps.pictures.bringBackFrom.mockRejectedValue(new Error('disk full'));

    await expect(applyRequestedRestore(deps)).rejects.toThrow('disk full');
    expect(deps.database.replaceWith).not.toHaveBeenCalled();
  });

  it('skips the safety copy on an empty database', async () => {
    const deps = backupDepsAt(NOW);
    deps.archive.seed(SAVED);
    deps.requests.requested = SAVED;
    deps.database.hasTables.mockResolvedValue(false);

    const outcome = await applyRequestedRestore(deps);

    expect(outcome).toMatchObject({ status: 'restored', previous: null });
    expect(deps.database.dumpTo).not.toHaveBeenCalled();
  });

  it('reports a backup that was deleted after it was asked for', async () => {
    const deps = backupDepsAt(NOW);
    deps.requests.requested = SAVED;

    expect(await applyRequestedRestore(deps)).toEqual({ status: 'missing', requested: SAVED });
    expect(deps.database.replaceWith).not.toHaveBeenCalled();
    expect(deps.requests.requested).toBeNull();
  });

  it('does not replace the data when the safety copy fails', async () => {
    const deps = backupDepsAt(NOW);
    deps.archive.seed(SAVED);
    deps.requests.requested = SAVED;
    deps.database.dumpTo.mockRejectedValue(new Error('disk full'));

    await expect(applyRequestedRestore(deps)).rejects.toThrow('disk full');
    expect(deps.database.replaceWith).not.toHaveBeenCalled();
  });

  it('keeps the request when the restore is cut short, so the next start can finish it', async () => {
    const deps = backupDepsAt(NOW);
    deps.archive.seed(SAVED);
    deps.requests.requested = SAVED;
    deps.database.replaceWith.mockRejectedValue(new Error('pg_restore exited with SIGTERM'));

    await expect(applyRequestedRestore(deps)).rejects.toThrow('SIGTERM');
    expect(deps.requests.requested).toBe(SAVED);
  });

  it('never rotates away the backup it is about to restore', async () => {
    const deps = backupDepsAt(NOW);
    const oldest = 'ratingo-before-restore-20261101-000000.dump';
    deps.archive.seed(oldest);
    deps.archive.seed('ratingo-before-restore-20261102-000000.dump');
    deps.requests.requested = oldest;

    const outcome = await applyRequestedRestore(deps);

    expect(outcome).toMatchObject({ status: 'restored', from: { name: oldest } });
    expect(deps.archive.names()).toContain(oldest);
    expect(deps.database.replaceWith).toHaveBeenCalledWith(`/backups/${oldest}`);
  });
});
