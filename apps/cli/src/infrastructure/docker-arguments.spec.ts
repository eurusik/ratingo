import * as fc from 'fast-check';

import { removeArguments, runArguments, stopArguments } from './docker-arguments';

describe('docker arguments', () => {
  const plan = {
    name: 'ratingo',
    image: 'ghcr.io/eurusik/ratingo:latest',
    port: { hostAddress: '127.0.0.1', hostPort: '9000' },
    data: { kind: 'folder' as const, source: '/srv/ratingo' },
    settings: { TMDB_API_KEY: 'secret-value' },
  };

  it('publishes the port, mounts the data and restarts the container on its own', () => {
    const args = runArguments(plan);

    expect(args).toEqual(expect.arrayContaining(['--publish', '127.0.0.1:9000:8080']));
    expect(args).toEqual(expect.arrayContaining(['--volume', '/srv/ratingo:/data']));
    expect(args).toEqual(expect.arrayContaining(['--restart', 'unless-stopped']));
    expect(args.at(-1)).toBe(plan.image);
  });

  it('binds every address when none was chosen', () => {
    expect(runArguments({ ...plan, port: { hostAddress: null, hostPort: '8080' } })).toEqual(
      expect.arrayContaining(['--publish', '8080:8080']),
    );
  });

  it('never puts the value of a setting on the command line', () => {
    fc.assert(
      fc.property(
        fc.dictionary(fc.stringMatching(/^[A-Z_]{3,12}$/), fc.stringMatching(/^[a-z0-9]{12,24}$/)),
        (settings) => {
          const args = runArguments({ ...plan, settings });
          for (const [name, value] of Object.entries(settings)) {
            expect(args).toContain(name);
            expect(args.join(' ')).not.toContain(value);
          }
        },
      ),
    );
  });

  it('gives the container a minute to stop', () => {
    expect(stopArguments('stop', 'ratingo')).toEqual(['stop', '--time', '60', 'ratingo']);
    expect(stopArguments('restart', 'ratingo')).toEqual(['restart', '--time', '60', 'ratingo']);
  });

  it('removes a container even when it is still running', () => {
    expect(removeArguments('ratingo')).toEqual(['rm', '--force', 'ratingo']);
  });
});
