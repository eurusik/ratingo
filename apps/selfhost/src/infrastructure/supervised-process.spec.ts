import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { SupervisedProcess } from './supervised-process';
import { silentLogger, withTempDir } from '../test-support/testing';

const RESTART_WAIT_MS = 4_000;

const until = async (condition: () => Promise<boolean> | boolean, timeoutMs: number) => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('condition was not met in time');
};

describe('SupervisedProcess', () => {
  it(
    'starts a crashed process again and stops it on request',
    () =>
      withTempDir(async (dir) => {
        const runs = join(dir, 'runs');
        const logger = silentLogger();
        const service = new SupervisedProcess(
          {
            name: 'crasher',
            command: process.execPath,
            args: [
              '-e',
              `const fs=require('fs');fs.appendFileSync(${JSON.stringify(runs)},'x');` +
                `if(fs.readFileSync(${JSON.stringify(runs)},'utf8').length<2)process.exit(1);` +
                `setInterval(()=>{},1000);`,
            ],
          },
          logger,
        );

        service.start();
        await until(
          async () => (await readFile(runs, 'utf8').catch(() => '')).length === 2,
          RESTART_WAIT_MS,
        );
        await service.stop();

        expect(logger.warn).toHaveBeenCalledWith(
          'process.exited',
          expect.objectContaining({ process: 'crasher', exit_code: 1, failures: 1 }),
        );
        expect(logger.info).toHaveBeenCalledWith(
          'process.stopped',
          expect.objectContaining({ process: 'crasher' }),
        );
      }),
    10_000,
  );

  it('keeps trying when the command cannot be started at all', async () => {
    const logger = silentLogger();
    const service = new SupervisedProcess(
      { name: 'missing', command: '/nonexistent/ratingo-command', args: [] },
      logger,
    );

    service.start();
    await until(() => logger.warn.mock.calls.length > 0, RESTART_WAIT_MS);
    await service.stop();

    expect(logger.warn).toHaveBeenCalledWith(
      'process.exited',
      expect.objectContaining({
        process: 'missing',
        failures: 1,
        error_message: expect.any(String),
      }),
    );
  });
});
