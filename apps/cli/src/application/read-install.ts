import { type ContainerDescription } from '../domain/container-plan';
import { type Install, isSettled } from '../domain/install';

import { type Cli } from './ports';

type ReadDeps = Pick<Cli, 'runtime' | 'ratingo' | 'config'>;
type WaitDeps = ReadDeps & Pick<Cli, 'terminal' | 'clock' | 'messages' | 'interruptions'>;

const MS_PER_SECOND = 1_000;

export const NOT_INSTALLED: Install = { state: 'missing', container: null };

export const findContainer = ({
  runtime,
  config,
}: Pick<Cli, 'runtime' | 'config'>): Promise<ContainerDescription | null> =>
  runtime.describe(config.containerName);

export const readInstall = async ({ runtime, ratingo, config }: ReadDeps): Promise<Install> => {
  const container = await runtime.describe(config.containerName);
  if (container === null) return NOT_INSTALLED;
  if (!container.running) return { state: 'stopped', container };
  return { state: await ratingo.phase(config.containerName), container };
};

export const waitUntilSettled = (deps: WaitDeps): Promise<Install> => {
  const { config, clock, terminal, messages, interruptions } = deps;
  const giveUpAt = clock.now().getTime() + config.waitSeconds * MS_PER_SECOND;
  return terminal.whileWaiting(messages.waiting, async () => {
    let install = await readInstall(deps);
    while (!isSettled(install.state) && clock.now().getTime() < giveUpAt) {
      interruptions.checkpoint();
      await clock.sleep(config.pollSeconds);
      install = await readInstall(deps);
    }
    return install;
  });
};
