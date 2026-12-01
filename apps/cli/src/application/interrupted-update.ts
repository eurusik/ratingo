import { previousNameOf } from '../domain/container-plan';

import { type Cli } from './ports';

type RollbackDeps = Pick<Cli, 'runtime' | 'config'>;
type RepairDeps = RollbackDeps & Pick<Cli, 'terminal' | 'messages'>;

export const putPreviousBack = async (
  { runtime, config }: RollbackDeps,
  shouldRun: boolean,
): Promise<void> => {
  const name = config.containerName;
  const previous = previousNameOf(name);
  if (await runtime.describe(previous)) {
    if (await runtime.describe(name)) await runtime.remove(name);
    await runtime.rename(previous, name);
  }
  if (shouldRun && (await runtime.describe(name))?.running === false) await runtime.start(name);
};

export const wasUpdateInterrupted = async ({ runtime, config }: RollbackDeps): Promise<boolean> =>
  (await runtime.describe(previousNameOf(config.containerName))) !== null;

export const repairInterruptedUpdate = async (cli: RepairDeps): Promise<void> => {
  const { runtime, config, terminal, messages } = cli;
  const previous = previousNameOf(config.containerName);
  if (!(await runtime.describe(previous))) return;
  if ((await runtime.describe(config.containerName))?.running) {
    await runtime.remove(previous);
    return;
  }
  await putPreviousBack(cli, true);
  terminal.note(messages.interruptedUpdateRepaired);
};
