import * as fc from 'fast-check';

import { InvalidServiceIdError, parseServiceId, serviceAccountFor } from './service-account';

describe('service account', () => {
  it('reads any positive whole number as an id', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 65_535 }), (id) => {
        expect(parseServiceId(String(id), 1000)).toBe(id);
      }),
    );
  });

  it('refuses zero, negatives, fractions and words instead of guessing', () => {
    fc.assert(
      fc.property(fc.constantFrom('0', '-1', '1.5', 'root', '10x'), (value) => {
        expect(() => parseServiceId(value, 1000)).toThrow(InvalidServiceIdError);
      }),
    );
  });

  it('uses the fallback when nothing is set', () => {
    expect(parseServiceId(undefined, 1000)).toBe(1000);
    expect(parseServiceId(' ', 1000)).toBe(1000);
  });

  it('drops privileges only when the launcher runs as root', () => {
    expect(serviceAccountFor(0, {})).toEqual({ uid: 1000, gid: 1000 });
    expect(serviceAccountFor(0, { RATINGO_UID: '1026', RATINGO_GID: '100' })).toEqual({
      uid: 1026,
      gid: 100,
    });
    expect(serviceAccountFor(1000, { RATINGO_UID: '1026' })).toEqual({});
  });
});
