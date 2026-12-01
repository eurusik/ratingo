import { EXIT, type ExitCode } from '../domain/exit-code';

import { BackupNotLocated, type Cli, RefusedByRatingo } from './ports';
import { readInstall } from './read-install';
import { requireBackups } from './require-backups';

type BackupDeps = Pick<Cli, 'runtime' | 'ratingo' | 'config' | 'terminal' | 'messages' | 'files'>;

export const backup = async (deps: BackupDeps, folder: string): Promise<ExitCode> => {
  const { ratingo, config, terminal, messages, files } = deps;
  if (!(await files.isFolder(folder))) {
    terminal.problem(messages.folderMissing(folder));
    return EXIT.MISUSE;
  }
  const readiness = await requireBackups(deps, await readInstall(deps));
  if (!readiness.ready) return readiness.exitCode;

  const hostFolder = files.absolute(folder);
  try {
    const fileName = await terminal.whileWaiting(messages.savingBackup, () =>
      ratingo.saveBackupTo(config.containerName, hostFolder),
    );
    const savedAt = files.absolute(hostFolder, fileName);
    terminal.result(messages.backupSaved(savedAt), savedAt);
    return EXIT.DONE;
  } catch (error) {
    if (error instanceof BackupNotLocated) terminal.problem(messages.backupPathUnknown);
    else if (error instanceof RefusedByRatingo) terminal.problem(error.message);
    else throw error;
    return EXIT.FAILED;
  }
};
