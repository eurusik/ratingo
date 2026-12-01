import * as fc from 'fast-check';

import { isNewerVersion } from './command-version';

const part = fc.integer({ min: 0, max: 500 });
const version = fc.tuple(part, part, part).map((parts) => parts.join('.'));

describe('isNewerVersion', () => {
  it('compares numbers, not text', () => {
    expect(isNewerVersion('2.10.0', '2.9.9')).toBe(true);
    expect(isNewerVersion('2.4.1', '2.4.0')).toBe(true);
    expect(isNewerVersion('3.0.0', '2.99.99')).toBe(true);
    expect(isNewerVersion('2.4.0', '2.4.1')).toBe(false);
  });

  it('reads a release tag as well as a bare version', () => {
    expect(isNewerVersion('v2.5.0', '2.4.1')).toBe(true);
    expect(isNewerVersion(' 2.5.0\n', '2.4.1')).toBe(true);
  });

  it('never calls a version newer than itself', () => {
    fc.assert(fc.property(version, (same) => expect(isNewerVersion(same, same)).toBe(false)));
  });

  it('is never true both ways round', () => {
    fc.assert(
      fc.property(version, version, (one, other) => {
        expect(isNewerVersion(one, other) && isNewerVersion(other, one)).toBe(false);
      }),
    );
  });

  it('says one of two different versions is the newer', () => {
    fc.assert(
      fc.property(version, version, (one, other) => {
        fc.pre(one !== other);
        expect(isNewerVersion(one, other) || isNewerVersion(other, one)).toBe(true);
      }),
    );
  });

  it('offers nothing when either side is not a version', () => {
    fc.assert(
      fc.property(version, fc.string(), (known, junk) => {
        fc.pre(!/^\s*v?\d+\.\d+\.\d+\s*$/.test(junk));
        expect(isNewerVersion(junk, known)).toBe(false);
        expect(isNewerVersion(known, junk)).toBe(false);
      }),
    );
  });
});
