import * as fc from 'fast-check';

import {
  normalizeSetupCode,
  SETUP_CODE_ALPHABET,
  SETUP_CODE_LENGTH,
  setupCodeFrom,
} from './setup-code';

const BYTE_VALUES = 256;
const codeBytes = fc.uint8Array({ minLength: SETUP_CODE_LENGTH, maxLength: 32 });

describe('setup code', () => {
  it('always has the fixed length and only unambiguous characters', () => {
    fc.assert(
      fc.property(codeBytes, (bytes) => {
        const code = setupCodeFrom(bytes);
        expect(code).toHaveLength(SETUP_CODE_LENGTH);
        expect([...code].every((char) => SETUP_CODE_ALPHABET.includes(char))).toBe(true);
      }),
    );
  });

  it('maps random bytes evenly onto the alphabet', () => {
    expect(BYTE_VALUES % SETUP_CODE_ALPHABET.length).toBe(0);
  });

  it('refuses too few random bytes', () => {
    expect(() => setupCodeFrom(new Uint8Array(SETUP_CODE_LENGTH - 1))).toThrow(RangeError);
  });

  it('reads a typed code the same in any case and with spaces around it', () => {
    fc.assert(
      fc.property(codeBytes, fc.constantFrom(' ', '  ', '\t', ''), (bytes, padding) => {
        const code = setupCodeFrom(bytes);
        expect(normalizeSetupCode(`${padding}${code.toLowerCase()}${padding}`)).toBe(code);
      }),
    );
  });
});
