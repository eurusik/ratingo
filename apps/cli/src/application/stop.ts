import { EXIT, type ExitCode } from '../domain/exit-code';

import { type Cli } from './ports';
import { findContainer, NOT_INSTALLED } from './read-install';
import { reportInstall } from './report-install';

type StopDeps = Pick<Cli, 'runtime' | 'ratingo' | 'config' | 'terminal' | 'messages'>;

export const stop = async (deps: StopDeps): Promise<ExitCode> => {
  const { runtime, config, terminal, messages } = deps;
  const container = await findContainer(deps);
  if (container === null) return reportInstall(deps, NOT_INSTALLED);
  if (container.running) {
    await terminal.whileWaiting(messages.stopping, () => runtime.stop(config.containerName));
  }
  terminal.result(messages.stopped);
  return EXIT.DONE;
};
