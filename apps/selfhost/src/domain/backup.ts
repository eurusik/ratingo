export const OWN_BACKUP_REASONS = ['nightly', 'manual', 'before-update', 'before-restore'] as const;

export type OwnBackupReason = (typeof OWN_BACKUP_REASONS)[number];

export const IMPORTED = 'imported';

export type BackupReason = OwnBackupReason | typeof IMPORTED;

export const holdsPictures = (reason: OwnBackupReason): boolean => reason === 'manual';

export interface BackupFile {
  name: string;
  reason: BackupReason;
  takenAt: Date;
}

export type RetentionPolicy = Readonly<Record<OwnBackupReason, number>>;

const BACKUP_EXTENSION = '.dump';
export const NIGHTLY_INTERVAL_MS = 24 * 60 * 60 * 1_000;
export const DEFAULT_NIGHTLY_BACKUPS = 7;
export const NIGHTLY_BACKUPS_ENV = 'RATINGO_NIGHTLY_BACKUPS';
export const UPDATE_BACKUP_ENV = 'RATINGO_UPDATE_BACKUP';

const KEEP_ALL = Number.POSITIVE_INFINITY;
const UPDATE_BACKUPS_KEPT = 3;
const RESTORE_BACKUPS_KEPT = 2;
const SWITCHED_OFF = 'off';
const WHOLE_NUMBER = /^\d+$/;

const NAME_PREFIX = 'ratingo';
const NAME_PATTERN = new RegExp(
  `^${NAME_PREFIX}-(${OWN_BACKUP_REASONS.join('|')})-(\\d{4})(\\d{2})(\\d{2})-(\\d{2})(\\d{2})(\\d{2})\\${BACKUP_EXTENSION}$`,
);

const twoDigits = (value: number): string => String(value).padStart(2, '0');

const toStamp = (takenAt: Date): string =>
  `${String(takenAt.getUTCFullYear()).padStart(4, '0')}${twoDigits(takenAt.getUTCMonth() + 1)}${twoDigits(takenAt.getUTCDate())}` +
  `-${twoDigits(takenAt.getUTCHours())}${twoDigits(takenAt.getUTCMinutes())}${twoDigits(takenAt.getUTCSeconds())}`;

export const backupFileName = (reason: OwnBackupReason, takenAt: Date): string =>
  `${NAME_PREFIX}-${reason}-${toStamp(takenAt)}${BACKUP_EXTENSION}`;

export const parseBackupFileName = (name: string): BackupFile | null => {
  const match = NAME_PATTERN.exec(name);
  if (!match) return null;
  const [, reason, year, month, day, hours, minutes, seconds] = match;
  const takenAt = new Date(
    Date.UTC(
      Number(year),
      Number(month) - 1,
      Number(day),
      Number(hours),
      Number(minutes),
      Number(seconds),
    ),
  );
  if (backupFileName(reason as OwnBackupReason, takenAt) !== name) return null;
  return { name, reason: reason as OwnBackupReason, takenAt };
};

export const isBackupFileName = (name: string): boolean => name.endsWith(BACKUP_EXTENSION);

const isOwn = (backup: BackupFile): backup is BackupFile & { reason: OwnBackupReason } =>
  backup.reason !== IMPORTED;

export const newestFirst = (a: BackupFile, b: BackupFile): number =>
  b.takenAt.getTime() - a.takenAt.getTime() || Number(a.name < b.name) - Number(a.name > b.name);

export const isNightlyBackupDue = (backups: readonly BackupFile[], now: Date): boolean => {
  const ownTimes = backups.filter(isOwn).map((backup) => backup.takenAt.getTime());
  if (ownTimes.length === 0) return true;
  return now.getTime() - Math.max(...ownTimes) >= NIGHTLY_INTERVAL_MS;
};

export const expiredBackups = (
  backups: readonly BackupFile[],
  retention: RetentionPolicy,
  protectedNames: readonly string[] = [],
): BackupFile[] =>
  OWN_BACKUP_REASONS.flatMap((reason) =>
    backups
      .filter((backup) => backup.reason === reason)
      .sort(newestFirst)
      .slice(retention[reason]),
  ).filter((backup) => !protectedNames.includes(backup.name));

export class InvalidBackupCountError extends RangeError {
  constructor(value: string) {
    super(`${NIGHTLY_BACKUPS_ENV} must be a whole number from 0 up, got "${value}"`);
    this.name = 'InvalidBackupCountError';
  }
}

export const nightlyBackupsFrom = (value: string | undefined): number => {
  if (value === undefined || value.trim() === '') return DEFAULT_NIGHTLY_BACKUPS;
  if (!WHOLE_NUMBER.test(value.trim())) throw new InvalidBackupCountError(value);
  return Number(value);
};

export const retentionFor = (nightlyBackups: number): RetentionPolicy => ({
  nightly: nightlyBackups,
  manual: KEEP_ALL,
  'before-update': UPDATE_BACKUPS_KEPT,
  'before-restore': RESTORE_BACKUPS_KEPT,
});

export interface BackupSettings {
  retention: RetentionPolicy;
  backsUpBeforeUpdate: boolean;
}

export const backupSettingsFrom = (
  env: Readonly<Record<string, string | undefined>>,
): BackupSettings => ({
  retention: retentionFor(nightlyBackupsFrom(env[NIGHTLY_BACKUPS_ENV])),
  backsUpBeforeUpdate: env[UPDATE_BACKUP_ENV]?.trim().toLowerCase() !== SWITCHED_OFF,
});

const BYTES_PER_KB = 1_024;
const SIZE_UNITS = ['B', 'KB', 'MB', 'GB'] as const;

export const formatSize = (bytes: number): string => {
  let value = bytes;
  let unit = 0;
  while (value >= BYTES_PER_KB && unit < SIZE_UNITS.length - 1) {
    value /= BYTES_PER_KB;
    unit += 1;
  }
  return `${unit === 0 ? value : value.toFixed(1)} ${SIZE_UNITS[unit]}`;
};
