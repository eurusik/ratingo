import { type ChildProcess } from 'node:child_process';

import { type MigrationState } from '../application/ports';
import { type RestoreDeps } from '../application/restore-backup';
import { type RetentionPolicy } from '../domain/backup';

import { BackupDir } from './backup-dir';
import { type ImageLayout } from './layout';
import { PicturePack } from './picture-pack';
import { PostgresBackupDatabase } from './postgres-backup';
import { RestoreRequestFile } from './restore-request-file';
import { type ServiceAccount } from './service-account';

export interface Backups extends RestoreDeps {
  migrations: MigrationState;
}

export const backupsIn = (
  layout: ImageLayout,
  account: ServiceAccount,
  retention: RetentionPolicy,
  onSpawn?: (child: ChildProcess) => void,
): Backups => {
  const database = new PostgresBackupDatabase(layout, account, onSpawn);
  return {
    archive: new BackupDir(layout.backupsDir, account),
    database,
    pictures: new PicturePack(layout.uploadsDir, account, onSpawn),
    migrations: database,
    requests: new RestoreRequestFile(layout.restoreRequestFile, account),
    retention,
    now: () => new Date(),
  };
};
