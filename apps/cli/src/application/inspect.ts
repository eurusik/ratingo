import { EXIT, type ExitCode } from '../domain/exit-code';

import { type Cli } from './ports';
import { findContainer, NOT_INSTALLED, readInstall } from './read-install';
import { reportInstall } from './report-install';

type InspectDeps = Pick<Cli, 'runtime' | 'ratingo' | 'config' | 'terminal' | 'messages'>;

const LOG_LINES = 200;

export const status = async (deps: InspectDeps): Promise<ExitCode> =>
  reportInstall(deps, await readInstall(deps));

export const logs = async (deps: InspectDeps): Promise<ExitCode> => {
  const { runtime, config, terminal } = deps;
  if ((await findContainer(deps)) === null) return reportInstall(deps, NOT_INSTALLED);
  terminal.text(await runtime.recentLogs(config.containerName, LOG_LINES));
  return EXIT.DONE;
};

export const version = async (deps: InspectDeps): Promise<ExitCode> => {
  const { terminal, messages } = deps;
  const container = await findContainer(deps);
  if (container === null) return reportInstall(deps, NOT_INSTALLED);
  if (container.version === null) {
    terminal.problem(messages.versionUnknown);
    return EXIT.DONE;
  }
  terminal.result(messages.versionIs(container.version), container.version);
  return EXIT.DONE;
};
