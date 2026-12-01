import * as fc from 'fast-check';

import { configFrom } from './config';
import { type InstallState, isRunning, isSettled, isUp, siteUrl } from './install';

const STATES: readonly InstallState[] = ['missing', 'stopped', 'starting', 'needs-setup', 'ready'];

describe('install states', () => {
  it('is up only when a page answers', () => {
    expect(STATES.filter(isUp)).toEqual(['needs-setup', 'ready']);
  });

  it('never counts something that is up as not running, or as still worth waiting for', () => {
    fc.assert(
      fc.property(fc.constantFrom(...STATES), (state) => {
        fc.pre(isUp(state));
        expect(isRunning(state)).toBe(true);
        expect(isSettled(state)).toBe(true);
      }),
    );
  });

  it('keeps waiting for a container that is starting or between restarts, not for a missing one', () => {
    expect(isSettled('starting')).toBe(false);
    expect(isSettled('stopped')).toBe(false);
    expect(isSettled('missing')).toBe(true);
  });
});

describe('siteUrl', () => {
  const config = configFrom({ RATINGO_PORT: '9000' });

  it('uses the port the install really has, and the configured one before there is an install', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 65535 }), (hostPort) => {
        const container = {
          running: true,
          image: '',
          imageId: '',
          version: null,
          settings: {},
          port: { hostAddress: null, hostPort: String(hostPort) },
          data: null,
        };
        expect(siteUrl(config, container)).toBe(`http://localhost:${hostPort}`);
        expect(siteUrl(config, { ...container, port: null })).toBe('http://localhost:9000');
        expect(siteUrl(config, null)).toBe('http://localhost:9000');
      }),
    );
  });
});
