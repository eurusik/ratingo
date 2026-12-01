import * as fc from 'fast-check';

import {
  type BackupFile,
  backupFileName,
  backupSettingsFrom,
  DEFAULT_NIGHTLY_BACKUPS,
  expiredBackups,
  formatSize,
  IMPORTED,
  InvalidBackupCountError,
  isNightlyBackupDue,
  NIGHTLY_INTERVAL_MS,
  nightlyBackupsFrom,
  OWN_BACKUP_REASONS,
  parseBackupFileName,
  retentionFor,
} from './backup';

const MS_PER_SECOND = 1_000;
const reason = fc.constantFrom(...OWN_BACKUP_REASONS);
const wholeSecond = fc
  .date({ min: new Date('2000-01-01T00:00:00Z'), max: new Date('2099-12-31T23:59:59Z') })
  .filter((date) => !Number.isNaN(date.getTime()))
  .map((date) => new Date(Math.floor(date.getTime() / MS_PER_SECOND) * MS_PER_SECOND));

const ownBackup = fc
  .record({ reason, takenAt: wholeSecond })
  .map(({ reason: why, takenAt }): BackupFile => ({
    name: backupFileName(why, takenAt),
    reason: why,
    takenAt,
  }));
const importedBackup = fc
  .record({ name: fc.stringMatching(/^[a-z]{1,8}\.dump$/), takenAt: wholeSecond })
  .map(({ name, takenAt }): BackupFile => ({ name, reason: IMPORTED, takenAt }));
const backups = fc.uniqueArray(fc.oneof(ownBackup, importedBackup), {
  selector: (backup) => backup.name,
  maxLength: 30,
});

describe('backup file names', () => {
  it('reads back the reason and the time it wrote', () => {
    fc.assert(
      fc.property(reason, wholeSecond, (why, takenAt) => {
        expect(parseBackupFileName(backupFileName(why, takenAt))).toEqual({
          name: backupFileName(why, takenAt),
          reason: why,
          takenAt,
        });
      }),
    );
  });

  it('names a backup by its reason and UTC time', () => {
    expect(backupFileName('nightly', new Date('2026-12-01T03:04:05.678Z'))).toBe(
      'ratingo-nightly-20261201-030405.dump',
    );
  });

  it.each([
    'my-library.dump',
    'ratingo-nightly-20261301-030405.dump',
    'ratingo-nightly-20261201-250405.dump',
    'ratingo-weekly-20261201-030405.dump',
    'ratingo-nightly-20261201-030405.dump.partial',
    '../ratingo-nightly-20261201-030405.dump',
  ])('does not take %s for one of its own', (name) => {
    expect(parseBackupFileName(name)).toBeNull();
  });
});

describe('nightly backup', () => {
  const now = new Date('2026-12-01T12:00:00Z');
  const takenAgo = (ms: number, why: BackupFile['reason'] = 'nightly'): BackupFile => ({
    name: `${why}-${ms}`,
    reason: why,
    takenAt: new Date(now.getTime() - ms),
  });

  it('is due when nothing was saved yet', () => {
    expect(isNightlyBackupDue([], now)).toBe(true);
  });

  it('waits a day after the newest backup of any kind Ratingo made', () => {
    expect(isNightlyBackupDue([takenAgo(NIGHTLY_INTERVAL_MS - 1, 'manual')], now)).toBe(false);
    expect(isNightlyBackupDue([takenAgo(NIGHTLY_INTERVAL_MS, 'before-update')], now)).toBe(true);
  });

  it('does not count a file somebody copied in', () => {
    expect(isNightlyBackupDue([takenAgo(0, IMPORTED)], now)).toBe(true);
  });

  it('is due exactly when every backup Ratingo made is at least a day old', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 3 * NIGHTLY_INTERVAL_MS }), { minLength: 1 }),
        (ages) => {
          const made = ages.map((age) => takenAgo(age));
          expect(isNightlyBackupDue(made, now)).toBe(Math.min(...ages) >= NIGHTLY_INTERVAL_MS);
        },
      ),
    );
  });
});

describe('expired backups', () => {
  it('keeps the newest of each kind and never more than allowed', () => {
    fc.assert(
      fc.property(backups, fc.integer({ min: 0, max: 10 }), (all, nightlyBackups) => {
        const retention = retentionFor(nightlyBackups);
        const expired = expiredBackups(all, retention);
        const kept = all.filter((backup) => !expired.includes(backup));

        for (const why of OWN_BACKUP_REASONS) {
          const keptOfKind = kept.filter((backup) => backup.reason === why);
          const expiredOfKind = expired.filter((backup) => backup.reason === why);
          expect(keptOfKind.length).toBeLessThanOrEqual(retention[why]);
          const oldestKept = Math.min(...keptOfKind.map((backup) => backup.takenAt.getTime()));
          for (const backup of expiredOfKind) {
            expect(backup.takenAt.getTime()).toBeLessThanOrEqual(oldestKept);
          }
        }
      }),
    );
  });

  it('never removes a backup the user made or copied in', () => {
    fc.assert(
      fc.property(backups, (all) => {
        const expired = expiredBackups(all, retentionFor(0));
        expect(expired.filter((backup) => backup.reason === 'manual')).toEqual([]);
        expect(expired.filter((backup) => backup.reason === IMPORTED)).toEqual([]);
      }),
    );
  });

  it('never removes a backup it was told to protect', () => {
    fc.assert(
      fc.property(backups, (all) => {
        const protectedNames = all.slice(0, 3).map((backup) => backup.name);
        const expired = expiredBackups(all, retentionFor(0), protectedNames);
        expect(expired.filter((backup) => protectedNames.includes(backup.name))).toEqual([]);
      }),
    );
  });

  it('removes nothing while there are fewer backups than it keeps', () => {
    fc.assert(
      fc.property(fc.uniqueArray(ownBackup, { selector: (b) => b.name, maxLength: 2 }), (few) => {
        expect(expiredBackups(few, retentionFor(DEFAULT_NIGHTLY_BACKUPS))).toEqual([]);
      }),
    );
  });
});

describe('RATINGO_NIGHTLY_BACKUPS', () => {
  it.each([
    [undefined, DEFAULT_NIGHTLY_BACKUPS],
    ['', DEFAULT_NIGHTLY_BACKUPS],
    ['0', 0],
    ['14', 14],
  ])('reads %s as %s', (value, expected) => {
    expect(nightlyBackupsFrom(value)).toBe(expected);
  });

  it.each(['-1', '1.5', 'many', '0x10', '1e1'])('refuses %s', (value) => {
    expect(() => nightlyBackupsFrom(value)).toThrow(InvalidBackupCountError);
  });

  it('reads back any whole number from zero up', () => {
    fc.assert(
      fc.property(fc.nat(), (count) => {
        expect(nightlyBackupsFrom(String(count))).toBe(count);
      }),
    );
  });
});

describe('backup settings', () => {
  it('keeps a week of nightly backups and backs up before an update by default', () => {
    expect(backupSettingsFrom({})).toEqual({
      retention: retentionFor(DEFAULT_NIGHTLY_BACKUPS),
      backsUpBeforeUpdate: true,
    });
  });

  it.each(['off', ' OFF '])('skips the backup before an update when it is set to %j', (value) => {
    expect(backupSettingsFrom({ RATINGO_UPDATE_BACKUP: value }).backsUpBeforeUpdate).toBe(false);
  });

  it('takes the nightly count from the environment', () => {
    expect(backupSettingsFrom({ RATINGO_NIGHTLY_BACKUPS: '3' }).retention.nightly).toBe(3);
  });
});

describe('formatSize', () => {
  it.each([
    [0, '0 B'],
    [1_023, '1023 B'],
    [1_024, '1.0 KB'],
    [75_497_472, '72.0 MB'],
    [5 * 1_024 ** 4, '5120.0 GB'],
  ])('writes %s bytes as %s', (bytes, text) => {
    expect(formatSize(bytes)).toBe(text);
  });
});
