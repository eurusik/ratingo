import { EXIT, type ExitCode } from '../domain/exit-code';
import { type Install, isUp, type RestoreOutcome } from '../domain/install';

import { confirm } from './confirm';
import { type Cli, Interrupted, RefusedByRatingo, RuntimeFailure } from './ports';
import { readInstall, waitUntilSettled } from './read-install';
import { requireBackups } from './require-backups';

type RestoreDeps = Pick<
  Cli,
  | 'runtime'
  | 'ratingo'
  | 'config'
  | 'terminal'
  | 'messages'
  | 'files'
  | 'options'
  | 'clock'
  | 'interruptions'
>;

interface Restarted {
  outcome: RestoreOutcome;
  install: Install;
}

const handOver = async (
  { ratingo, config, terminal }: RestoreDeps,
  hostFile: string,
): Promise<boolean> => {
  try {
    await ratingo.askToRestore(config.containerName, hostFile);
    return true;
  } catch (error) {
    if (!(error instanceof RefusedByRatingo)) throw error;
    terminal.problem(error.message);
    return false;
  }
};

const restartToApply = async (deps: RestoreDeps): Promise<void> => {
  const { runtime, config, terminal, messages, interruptions } = deps;
  try {
    interruptions.checkpoint();
    terminal.note(messages.restoring);
    await runtime.restart(config.containerName);
  } catch (error) {
    if (error instanceof RuntimeFailure || error instanceof Interrupted) {
      terminal.problem(messages.restoreStillPending);
    }
    throw error;
  }
};

const readOutcome = async (deps: RestoreDeps): Promise<Restarted> => {
  const { ratingo, config, terminal, messages } = deps;
  try {
    const install = await waitUntilSettled(deps);
    return { install, outcome: await ratingo.restoreOutcomeOfThisRun(config.containerName) };
  } catch (error) {
    if (error instanceof Interrupted || error instanceof RuntimeFailure) {
      terminal.problem(messages.restoreUnclear);
    }
    throw error;
  }
};

const keepPreviousData = async (deps: RestoreDeps, previousData: string | null): Promise<void> => {
  const { ratingo, config, terminal, messages, files } = deps;
  if (previousData === null) return;
  try {
    const here = files.absolute(files.currentFolder());
    await ratingo.copyBackupTo(config.containerName, previousData, here);
    terminal.note(messages.restoreUndo(previousData));
  } catch (error) {
    if (!(error instanceof RuntimeFailure)) throw error;
    terminal.problem(messages.previousDataStayedInside(previousData));
  }
};

const reportRestore = async (
  deps: RestoreDeps,
  { outcome, install }: Restarted,
): Promise<ExitCode> => {
  const { terminal, messages } = deps;
  if (outcome.status !== 'applied') {
    terminal.problem(
      outcome.status === 'failed' ? messages.restoreFailed : messages.restoreUnclear,
    );
    return EXIT.FAILED;
  }
  if (!isUp(install.state)) {
    terminal.problem(messages.restoredButNotUp);
    await keepPreviousData(deps, outcome.previousData);
    return EXIT.NOT_READY;
  }
  terminal.result(messages.restoreDone);
  await keepPreviousData(deps, outcome.previousData);
  return EXIT.DONE;
};

export const restore = async (deps: RestoreDeps, file: string): Promise<ExitCode> => {
  const { terminal, messages, files } = deps;
  if (!(await files.isFile(file))) {
    terminal.problem(messages.fileMissing(file));
    return EXIT.MISUSE;
  }
  const readiness = await requireBackups(deps, await readInstall(deps));
  if (!readiness.ready) return readiness.exitCode;
  if (!(await confirm(deps, messages.restoreQuestion(file)))) return EXIT.FAILED;
  if (!(await handOver(deps, files.absolute(file)))) return EXIT.FAILED;

  await restartToApply(deps);
  return reportRestore(deps, await readOutcome(deps));
};
