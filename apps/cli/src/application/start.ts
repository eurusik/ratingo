import { planNewInstall, portOf } from '../domain/container-plan';
import { EXIT, type ExitCode } from '../domain/exit-code';
import { type Install, isUp } from '../domain/install';

import { pullShowingProgress } from './download-image';
import { explainRuntimeFailure } from './explain-failure';
import { type Cli, RuntimeFailure } from './ports';
import { readInstall, waitUntilSettled } from './read-install';
import { reportInstall } from './report-install';

type StartDeps = Pick<
  Cli,
  | 'runtime'
  | 'ratingo'
  | 'config'
  | 'terminal'
  | 'messages'
  | 'shell'
  | 'command'
  | 'clock'
  | 'interruptions'
>;

const downloadIfAbsent = async (deps: StartDeps): Promise<boolean> => {
  const { runtime, config, terminal, messages } = deps;
  if ((await runtime.imageId(config.image)) !== null) return true;
  const labels = { checking: messages.downloading, downloading: messages.downloading };
  if (await pullShowingProgress(deps, config.image, labels)) return true;
  terminal.problem(messages.cannotDownload);
  return false;
};

const installFresh = async (deps: StartDeps): Promise<boolean> => {
  const { runtime, config, terminal, messages, shell, interruptions } = deps;
  if (!(await downloadIfAbsent(deps))) return false;
  interruptions.checkpoint();
  terminal.note(messages.starting);
  const plan = planNewInstall(config, shell);
  try {
    await runtime.create(plan);
    return true;
  } catch (error) {
    if (!(error instanceof RuntimeFailure)) throw error;
    explainRuntimeFailure(deps, error, { port: plan.port, canBeChosen: true });
    if (await runtime.describe(config.containerName)) await runtime.remove(config.containerName);
    return false;
  }
};

const startStopped = async (deps: StartDeps, { container }: Install): Promise<boolean> => {
  const { runtime, config, terminal, messages } = deps;
  terminal.note(messages.starting);
  try {
    await runtime.start(config.containerName);
    return true;
  } catch (error) {
    if (!(error instanceof RuntimeFailure)) throw error;
    explainRuntimeFailure(deps, error, { port: portOf(config, container), canBeChosen: false });
    return false;
  }
};

const suggestPath = ({ command, terminal, messages }: StartDeps): void => {
  if (!command.isOnPath) terminal.note(messages.notOnPath(command.path, command.folder));
};

export const start = async (deps: StartDeps): Promise<ExitCode> => {
  const install = await readInstall(deps);
  const isFirstStart = install.state === 'missing';
  if (isFirstStart && !(await installFresh(deps))) return EXIT.FAILED;
  if (install.state === 'stopped' && !(await startStopped(deps, install))) return EXIT.FAILED;
  const settled = await waitUntilSettled(deps);
  if (isFirstStart && isUp(settled.state)) await deps.terminal.welcome(deps.command.version);
  const exitCode = await reportInstall(deps, settled);
  suggestPath(deps);
  return exitCode;
};
