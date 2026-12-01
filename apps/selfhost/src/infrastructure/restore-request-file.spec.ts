import { stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { withTempDir } from '../test-support/testing';

import { RestoreRequestFile } from './restore-request-file';

const OWNER_ONLY = 0o600;
const PERMISSION_BITS = 0o777;

describe('RestoreRequestFile', () => {
  it('asks for nothing until a backup is named, and forgets it when cleared', () =>
    withTempDir(async (dir) => {
      const path = join(dir, 'restore-request');
      const requests = new RestoreRequestFile(path, {});

      expect(await requests.read()).toBeNull();

      await requests.write('ratingo-manual-20261201-030405.dump');
      expect(await requests.read()).toBe('ratingo-manual-20261201-030405.dump');
      expect((await stat(path)).mode & PERMISSION_BITS).toBe(OWNER_ONLY);

      await requests.clear();
      await requests.clear();
      expect(await requests.read()).toBeNull();
    }));

  it('reads an empty file as no request', () =>
    withTempDir(async (dir) => {
      const path = join(dir, 'restore-request');
      await writeFile(path, '\n');

      expect(await new RestoreRequestFile(path, {}).read()).toBeNull();
    }));
});
