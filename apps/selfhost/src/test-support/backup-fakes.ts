import {
  type ArchivedBackup,
  type BackupArchive,
  type BackupDatabase,
  type BackupPictures,
  type RestoreRequests,
  type WriteDump,
} from '../application/ports';
import { IMPORTED, parseBackupFileName, retentionFor } from '../domain/backup';

const DUMP_BYTES = 1_024;

class InMemoryArchive implements BackupArchive {
  readonly backups = new Map<string, ArchivedBackup>();

  seed(name: string, takenAt = new Date(0)): void {
    this.backups.set(name, {
      ...(parseBackupFileName(name) ?? { name, reason: IMPORTED, takenAt }),
      path: `/backups/${name}`,
      bytes: DUMP_BYTES,
    });
  }

  list = async (): Promise<ArchivedBackup[]> => [...this.backups.values()];

  find = async (name: string): Promise<ArchivedBackup | null> => this.backups.get(name) ?? null;

  store = async (name: string, writeDump: WriteDump): Promise<ArchivedBackup> => {
    await writeDump(`/backups/${name}.partial`);
    this.seed(name);
    return this.backups.get(name) as ArchivedBackup;
  };

  remove = async (name: string): Promise<void> => {
    this.backups.delete(name);
  };

  discardUnfinished = async (): Promise<void> => undefined;

  names(): string[] {
    return [...this.backups.keys()].sort();
  }
}

class InMemoryRequests implements RestoreRequests {
  constructor(public requested: string | null = null) {}

  read = async (): Promise<string | null> => this.requested;

  write = async (backupName: string): Promise<void> => {
    this.requested = backupName;
  };

  clear = async (): Promise<void> => {
    this.requested = null;
  };
}

const fakeDatabase = (
  overrides: Partial<Record<keyof BackupDatabase, jest.Mock>> = {},
): Record<keyof BackupDatabase, jest.Mock> => ({
  dumpTo: jest.fn().mockResolvedValue(undefined),
  assertReadable: jest.fn().mockResolvedValue(undefined),
  hasTables: jest.fn().mockResolvedValue(true),
  replaceWith: jest.fn().mockResolvedValue(undefined),
  recoverInterruptedReplace: jest.fn().mockResolvedValue(false),
  ...overrides,
});

const fakePictures = (): Record<keyof BackupPictures, jest.Mock> => ({
  addTo: jest.fn().mockResolvedValue(undefined),
  withDump: jest.fn(async (path: string, use: (dumpPath: string) => Promise<void>) => use(path)),
  bringBackFrom: jest.fn().mockResolvedValue(undefined),
});

export const backupDepsAt = (now: Date, nightlyBackups = 2) => {
  const archive = new InMemoryArchive();
  const database = fakeDatabase();
  const requests = new InMemoryRequests();
  return {
    archive,
    database,
    pictures: fakePictures(),
    requests,
    retention: retentionFor(nightlyBackups),
    now: () => now,
  };
};
