import {
  type ArchivedBackup,
  type BackupDatabase,
  type BackupPictures,
  type RestoreRequests,
} from './ports';
import { type BackupDeps, takeBackup } from './take-backup';

export class UnknownBackupError extends Error {
  constructor(name: string) {
    super(`there is no backup named "${name}". Run "ratingo backups" to see the saved ones.`);
    this.name = 'UnknownBackupError';
  }
}

export interface RestoreDeps extends Omit<BackupDeps, 'database' | 'pictures' | 'requests'> {
  database: BackupDatabase;
  pictures: BackupPictures;
  requests: RestoreRequests;
}

export type RestoreOutcome =
  | { status: 'none' }
  | { status: 'missing'; requested: string }
  | { status: 'restored'; from: ArchivedBackup; previous: ArchivedBackup | null };

export const requestRestore = async (
  {
    archive,
    database,
    pictures,
    requests,
  }: Pick<RestoreDeps, 'archive' | 'database' | 'pictures' | 'requests'>,
  name: string,
): Promise<ArchivedBackup> => {
  const backup = await archive.find(name);
  if (!backup) throw new UnknownBackupError(name);
  await pictures.withDump(backup.path, (dump) => database.assertReadable(dump));
  await requests.write(backup.name);
  return backup;
};

export const applyRequestedRestore = async (deps: RestoreDeps): Promise<RestoreOutcome> => {
  const requested = await deps.requests.read();
  if (requested === null) return { status: 'none' };
  const from = await deps.archive.find(requested);
  if (!from) {
    await deps.requests.clear();
    return { status: 'missing', requested };
  }
  const previous = (await deps.database.hasTables())
    ? (await takeBackup(deps, 'before-restore')).backup
    : null;
  await deps.pictures.bringBackFrom(from.path);
  await deps.pictures.withDump(from.path, (dump) => deps.database.replaceWith(dump));
  await deps.requests.clear();
  return { status: 'restored', from, previous };
};
