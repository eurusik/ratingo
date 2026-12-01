import { type ContainerPlan, type PortBinding } from '../domain/container-plan';

import { DATA_DIR, INSIDE_PORT } from './ratingo-image';

const MANAGED_LABEL = 'top.ratingo.cli=1';
const STOP_SECONDS = '60';
const RESTART_POLICY = 'unless-stopped';
const LOG_SIZE_LIMIT = 'max-size=10m';
const LOG_FILE_LIMIT = 'max-file=3';

const publishArgument = ({ hostAddress, hostPort }: PortBinding): string =>
  `${hostAddress ? `${hostAddress}:` : ''}${hostPort}:${INSIDE_PORT}`;

export const runArguments = (plan: ContainerPlan): string[] => [
  'run',
  '--detach',
  '--name',
  plan.name,
  '--restart',
  RESTART_POLICY,
  '--publish',
  publishArgument(plan.port),
  '--volume',
  `${plan.data.source}:${DATA_DIR}`,
  '--stop-timeout',
  STOP_SECONDS,
  '--log-opt',
  LOG_SIZE_LIMIT,
  '--log-opt',
  LOG_FILE_LIMIT,
  '--label',
  MANAGED_LABEL,
  ...Object.keys(plan.settings).flatMap((setting) => ['--env', setting]),
  plan.image,
];

export const removeArguments = (name: string): string[] => ['rm', '--force', name];

export const stopArguments = (verb: 'stop' | 'restart', name: string): string[] => [
  verb,
  '--time',
  STOP_SECONDS,
  name,
];
