import { type BackupFile } from '../domain/backup';
import { type TmdbKeyProblem } from '../domain/setup-form';
import { type ProviderKeys, type SelfhostSettings } from '../domain/settings';

export interface SettingsStore {
  read(): Promise<SelfhostSettings | null>;
  write(settings: SelfhostSettings): Promise<void>;
}

export interface SetupRequest {
  keys: ProviderKeys;
  siteUrl: string;
}

export type SetupPrompt = () => Promise<SetupRequest>;

export type FindTmdbKeyProblem = (apiKey: string) => Promise<TmdbKeyProblem | null>;

export type Environment = Readonly<Record<string, string | undefined>>;

export interface ArchivedBackup extends BackupFile {
  path: string;
  bytes: number;
}

export type WriteDump = (path: string) => Promise<void>;

export interface BackupArchive {
  list(): Promise<ArchivedBackup[]>;
  find(name: string): Promise<ArchivedBackup | null>;
  store(name: string, writeDump: WriteDump): Promise<ArchivedBackup>;
  remove(name: string): Promise<void>;
  discardUnfinished(): Promise<void>;
}

export interface BackupDatabase {
  dumpTo: WriteDump;
  assertReadable(path: string): Promise<void>;
  hasTables(): Promise<boolean>;
  replaceWith(path: string): Promise<void>;
  recoverInterruptedReplace(): Promise<boolean>;
}

export interface BackupPictures {
  addTo(dumpPath: string): Promise<void>;
  withDump(backupPath: string, use: (dumpPath: string) => Promise<void>): Promise<void>;
  bringBackFrom(backupPath: string): Promise<void>;
}

export interface RestoreRequests {
  read(): Promise<string | null>;
  write(backupName: string): Promise<void>;
  clear(): Promise<void>;
}

export interface MigrationState {
  applied(): Promise<number>;
  available(): Promise<number>;
}
