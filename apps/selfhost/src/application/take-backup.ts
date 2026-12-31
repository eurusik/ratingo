import {
  backupFileName,
  expiredBackups,
  holdsPictures,
  isNightlyBackupDue,
  type OwnBackupReason,
  type RetentionPolicy,
} from '../domain/backup';

import {
  type ArchivedBackup,
  type BackupArchive,
  type BackupDatabase,
  type BackupPictures,
  type MigrationState,
  type RestoreRequests,
} from './ports';

export interface BackupDeps {
  archive: BackupArchive;
  database: Pick<BackupDatabase, 'dumpTo'>;
  pictures: Pick<BackupPictures, 'addTo'>;
  requests: Pick<RestoreRequests, 'read'>;
  retention: RetentionPolicy;
  now: () => Date;
}

export interface TakenBackup {
  backup: ArchivedBackup;
  removed: string[];
  rotationFailure?: unknown;
}

const removeExpired = async (
  { archive, requests, retention }: BackupDeps,
  justTaken: string,
): Promise<string[]> => {
  const awaitingRestore = await requests.read();
  const expired = expiredBackups(await archive.list(), retention, [
    justTaken,
    ...(awaitingRestore === null ? [] : [awaitingRestore]),
  ]);
  await Promise.all(expired.map((candidate) => archive.remove(candidate.name)));
  return expired.map((candidate) => candidate.name);
};

export const takeBackup = async (
  deps: BackupDeps,
  reason: OwnBackupReason,
): Promise<TakenBackup> => {
  const backup = await deps.archive.store(backupFileName(reason, deps.now()), async (path) => {
    await deps.database.dumpTo(path);
    if (holdsPictures(reason)) await deps.pictures.addTo(path);
  });
  try {
    return { backup, removed: await removeExpired(deps, backup.name) };
  } catch (rotationFailure) {
    return { backup, removed: [], rotationFailure };
  }
};

export const takeNightlyBackupIfDue = async (deps: BackupDeps): Promise<TakenBackup | null> => {
  if (deps.retention.nightly === 0) return null;
  if (!isNightlyBackupDue(await deps.archive.list(), deps.now())) return null;
  return takeBackup(deps, 'nightly');
};

export const backUpBeforeMigrations = async (
  deps: BackupDeps,
  migrations: MigrationState,
): Promise<TakenBackup | null> => {
  const applied = await migrations.applied();
  if (applied === 0) return null;
  if ((await migrations.available()) <= applied) return null;
  return takeBackup(deps, 'before-update');
};
