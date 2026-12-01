import { type Install, siteUrl } from '../domain/install';

import { type Cli, Interrupted, RuntimeFailure, type Standing } from './ports';
import { readInstall } from './read-install';

type StandingDeps = Pick<Cli, 'runtime' | 'ratingo' | 'config' | 'messages' | 'clock'>;

const PATIENCE_SECONDS = 1;
const START_COMMAND = 'ratingo start';
const LOGS_COMMAND = 'ratingo logs';

const standingOf = (
  { messages, config }: StandingDeps,
  { state, container }: Install,
): Standing => {
  const url = siteUrl(config, container);
  switch (state) {
    case 'ready':
      return { tone: 'good', label: messages.badgeRunning, pointer: url };
    case 'needs-setup':
      return { tone: 'attention', label: messages.badgeNeedsSetup, pointer: url };
    case 'starting':
      return { tone: 'attention', label: messages.standingStarting, pointer: LOGS_COMMAND };
    case 'stopped':
      return { tone: 'quiet', label: messages.standingStopped, pointer: START_COMMAND };
    case 'missing':
      return { tone: 'quiet', label: messages.standingMissing, pointer: START_COMMAND };
  }
};

const lookUp = async (deps: StandingDeps): Promise<Standing | null> => {
  try {
    if ((await deps.runtime.availability()) !== 'ready') return null;
    return standingOf(deps, await readInstall(deps));
  } catch (error) {
    if (error instanceof RuntimeFailure || error instanceof Interrupted) return null;
    throw error;
  }
};

export const readStanding = (deps: StandingDeps): Promise<Standing | null> =>
  deps.clock.within(PATIENCE_SECONDS, () => lookUp(deps));
