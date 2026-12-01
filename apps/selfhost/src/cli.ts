import { type ArchivedBackup } from './application/ports';
import { requestRestore } from './application/restore-backup';
import { takeBackup } from './application/take-backup';
import { backupSettingsFrom, formatSize, newestFirst } from './domain/backup';
import { CLI_USAGE, type CliCommand, parseCliCommand } from './domain/cli-command';
import { API_PORT, LOOPBACK } from './domain/runtime';
import { type Backups, backupsIn } from './infrastructure/backups';
import { type ImageLayout, imageLayout } from './infrastructure/layout';
import { httpOk } from './infrastructure/readiness';
import { serviceAccountFor } from './infrastructure/service-account';

const EXIT_OK = 0;
const EXIT_FAILED = 1;
const EXIT_USAGE = 2;
const API_HEALTH_URL = `http://${LOOPBACK}:${API_PORT}/api/health`;

type Print = (line: string) => void;

const formatBackupLine = (backup: ArchivedBackup): string =>
  `${backup.name}  ${formatSize(backup.bytes)}  ${backup.takenAt.toISOString()}`;

const saveBackup = async (
  backups: Backups,
  printsOnlyPath: boolean,
  print: Print,
): Promise<number> => {
  if (!(await httpOk(API_HEALTH_URL)())) {
    print('Ratingo is not running yet. Finish the setup and wait for the site to open.');
    return EXIT_FAILED;
  }
  const { backup, removed, rotationFailure } = await takeBackup(backups, 'manual');
  if (printsOnlyPath) {
    print(backup.path);
    return EXIT_OK;
  }
  print(`Saved ${backup.path} (${formatSize(backup.bytes)}).`);
  print(`Copy it out of the container: docker cp ratingo:${backup.path} .`);
  if (removed.length > 0) print(`Removed ${removed.length} older backup(s).`);
  if (rotationFailure !== undefined) print('Older backups could not be removed this time.');
  return EXIT_OK;
};

const listBackups = async (backups: Backups, print: Print): Promise<number> => {
  const found = await backups.archive.list();
  if (found.length === 0) {
    print('No backups yet. Run: ratingo backup');
    return EXIT_OK;
  }
  found.sort(newestFirst).forEach((backup) => print(formatBackupLine(backup)));
  return EXIT_OK;
};

const scheduleRestore = async (
  backups: Backups,
  layout: ImageLayout,
  backupName: string,
  print: Print,
): Promise<number> => {
  const backup = await requestRestore(backups, backupName);
  print(`${backup.name} will replace the current data on the next start.`);
  print('Apply it now: docker restart ratingo');
  print(`The current data is saved to ${layout.backupsDir} first, so the restore can be undone.`);
  return EXIT_OK;
};

const run = async (command: CliCommand, print: Print): Promise<number> => {
  if (command.kind === 'help') {
    if (command.problem) print(`ratingo: ${command.problem}\n`);
    print(CLI_USAGE);
    return command.problem ? EXIT_USAGE : EXIT_OK;
  }
  const layout = imageLayout(process.env);
  const backups = backupsIn(
    layout,
    serviceAccountFor(process.getuid?.(), process.env),
    backupSettingsFrom(process.env).retention,
  );
  if (command.kind === 'list-backups') return listBackups(backups, print);
  if (command.kind === 'backup') return saveBackup(backups, command.printsOnlyPath, print);
  return scheduleRestore(backups, layout, command.backupName, print);
};

const print: Print = (line) => process.stdout.write(`${line}\n`);

run(parseCliCommand(process.argv.slice(2)), print)
  .then((exitCode) => process.exit(exitCode))
  .catch((error: unknown) => {
    process.stderr.write(`ratingo: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(EXIT_FAILED);
  });
