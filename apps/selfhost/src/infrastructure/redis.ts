import { LOOPBACK, REDIS_PORT } from '../domain/runtime';

import { captureOutput, type ProcessSpec } from './command';
import { type ImageLayout } from './layout';
import { type ServiceAccount } from './service-account';
import { type Probe } from './readiness';

const PONG = 'PONG';

export const redisProcess = (layout: ImageLayout, account: ServiceAccount): ProcessSpec => ({
  name: 'redis',
  command: 'redis-server',
  args: [
    '--bind',
    LOOPBACK,
    '--port',
    String(REDIS_PORT),
    '--dir',
    layout.redisDataDir,
    '--appendonly',
    'yes',
    '--appendfsync',
    'everysec',
    '--save',
    '',
    '--maxmemory-policy',
    'noeviction',
  ],
  ...account,
});

export const redisReady = (): Probe => () =>
  captureOutput({
    name: 'redis-cli ping',
    command: 'redis-cli',
    args: ['-h', LOOPBACK, '-p', String(REDIS_PORT), 'ping'],
  })
    .then((reply) => reply === PONG)
    .catch(() => false);
