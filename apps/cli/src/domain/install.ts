import { type CliConfig } from './config';
import { type ContainerDescription, portOf } from './container-plan';

export type RunningPhase = 'starting' | 'needs-setup' | 'ready';

export type InstallState = 'missing' | 'stopped' | RunningPhase;

export interface Install {
  state: InstallState;
  container: ContainerDescription | null;
}

export type RestoreOutcome =
  { status: 'applied'; previousData: string | null } | { status: 'failed' } | { status: 'unclear' };

export const isUp = (state: InstallState): boolean => state === 'ready' || state === 'needs-setup';

export const isSettled = (state: InstallState): boolean => isUp(state) || state === 'missing';

export const isRunning = (state: InstallState): state is RunningPhase =>
  state !== 'missing' && state !== 'stopped';

export const siteUrl = (config: CliConfig, container: ContainerDescription | null): string =>
  `http://localhost:${portOf(config, container).hostPort}`;
