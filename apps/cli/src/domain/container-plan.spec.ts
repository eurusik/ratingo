import * as fc from 'fast-check';

import { configFrom } from './config';
import {
  type ContainerDescription,
  dataOf,
  imageToFollow,
  planNewInstall,
  planReplacement,
  previousNameOf,
  SETTINGS_FROM_SHELL,
} from './container-plan';
import { isRunning, isSettled, siteUrl } from './install';

const config = configFrom({});
const existing = (overrides: Partial<ContainerDescription> = {}): ContainerDescription => ({
  running: true,
  image: 'ghcr.io/eurusik/ratingo:2.3',
  imageId: 'sha256:old',
  version: '2.3.1',
  settings: {},
  port: { hostAddress: '127.0.0.1', hostPort: '9000' },
  data: { kind: 'folder', source: '/srv/ratingo' },
  ...overrides,
});
const settingValue = fc.stringMatching(/^[A-Za-z0-9:/._=-]{1,24}$/);

describe('planNewInstall', () => {
  it('uses the configured port and volume and only the Ratingo settings from the shell', () => {
    expect(
      planNewInstall(configFrom({ RATINGO_PORT: '9000' }), { TMDB_API_KEY: 'k', HOME: '/h' }),
    ).toEqual({
      name: 'ratingo',
      image: 'ghcr.io/eurusik/ratingo:latest',
      port: { hostAddress: null, hostPort: '9000' },
      data: { kind: 'volume', source: 'ratingo' },
      settings: { TMDB_API_KEY: 'k' },
    });
  });
});

describe('planReplacement', () => {
  it('keeps the image, port, data and Ratingo settings of the container it replaces', () => {
    fc.assert(
      fc.property(
        fc.dictionary(fc.constantFrom(...SETTINGS_FROM_SHELL, 'RATINGO_UID'), settingValue),
        fc.dictionary(fc.constantFrom('PATH', 'NODE_ENV', 'RATINGO_APP_DIR'), settingValue),
        (kept, dropped) => {
          expect(planReplacement(config, existing({ settings: { ...dropped, ...kept } }))).toEqual({
            name: 'ratingo',
            image: 'ghcr.io/eurusik/ratingo:2.3',
            port: { hostAddress: '127.0.0.1', hostPort: '9000' },
            data: { kind: 'folder', source: '/srv/ratingo' },
            settings: kept,
          });
        },
      ),
    );
  });

  it('falls back to the defaults when the old container had no port', () => {
    expect(planReplacement(config, existing({ port: null })).port).toEqual({
      hostAddress: null,
      hostPort: '8080',
    });
  });
});

describe('imageToFollow', () => {
  it('stays on the image the install was made from unless another one is asked for', () => {
    expect(imageToFollow(config, existing())).toBe('ghcr.io/eurusik/ratingo:2.3');
    expect(imageToFollow(configFrom({ RATINGO_IMAGE: 'other:1' }), existing())).toBe('other:1');
    expect(imageToFollow(config, existing({ image: '' }))).toBe(config.image);
  });
});

describe('what is known about an install', () => {
  it('names the parked container and where the data is', () => {
    expect(previousNameOf('ratingo')).toBe('ratingo-previous');
    expect(dataOf(config, existing())).toEqual({ kind: 'folder', source: '/srv/ratingo' });
    expect(dataOf(config, existing({ data: null }))).toEqual({ kind: 'volume', source: 'ratingo' });
  });

  it('builds the site address from the port the container really uses', () => {
    expect(siteUrl(config, existing())).toBe('http://localhost:9000');
    expect(siteUrl(config, null)).toBe('http://localhost:8080');
  });

  it('tells a running install from one that is not, and a finished start from one in progress', () => {
    expect(['starting', 'needs-setup', 'ready'].every((state) => isRunning(state as never))).toBe(
      true,
    );
    expect(isRunning('stopped') || isRunning('missing')).toBe(false);
    expect(isSettled('ready') && isSettled('needs-setup') && isSettled('missing')).toBe(true);
    expect(isSettled('starting') || isSettled('stopped')).toBe(false);
  });
});
