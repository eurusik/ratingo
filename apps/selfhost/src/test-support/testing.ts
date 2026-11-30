import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { type Logger } from '../infrastructure/json-logger';

export const silentLogger = (): Logger & {
  info: jest.Mock;
  warn: jest.Mock;
  error: jest.Mock;
} => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
});

export const withTempDir = async <T>(run: (dir: string) => Promise<T>): Promise<T> => {
  const dir = await mkdtemp(join(tmpdir(), 'ratingo-selfhost-'));
  try {
    return await run(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
};
