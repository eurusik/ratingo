import { EXIT, type ExitCode } from '../domain/exit-code';

import { confirm } from './confirm';
import { type Cli } from './ports';
import { findContainer, NOT_INSTALLED } from './read-install';
import { reportInstall } from './report-install';

type UninstallDeps = Pick<
  Cli,
  | 'runtime'
  | 'ratingo'
  | 'config'
  | 'terminal'
  | 'messages'
  | 'options'
  | 'command'
  | 'interruptions'
>;

const stopAndRemove = async (
  { runtime, config, interruptions }: UninstallDeps,
  isRunning: boolean,
): Promise<void> => {
  const name = config.containerName;
  if (isRunning) await runtime.stop(name);
  if (interruptions.interrupted) {
    if (isRunning) await runtime.start(name);
    interruptions.checkpoint();
  }
  await runtime.remove(name);
};

export const uninstall = async (deps: UninstallDeps): Promise<ExitCode> => {
  const { terminal, messages, command } = deps;
  const container = await findContainer(deps);
  if (container === null) return reportInstall(deps, NOT_INSTALLED);
  const { data } = container;
  const question = data ? messages.uninstallQuestion : messages.uninstallWithDataQuestion;
  if (!(await confirm(deps, question))) return EXIT.FAILED;

  await terminal.whileWaiting(messages.stopping, () => stopAndRemove(deps, container.running));

  terminal.result(data ? messages.uninstalled(data.source) : messages.uninstalledWithData);
  if (data?.kind === 'volume') terminal.note(messages.deleteVolumeHint(data.source));
  terminal.note(messages.removeCommandHint(command.path));
  return EXIT.DONE;
};
