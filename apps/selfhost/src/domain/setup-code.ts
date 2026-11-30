export const SETUP_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const SETUP_CODE_LENGTH = 8;

export const setupCodeFrom = (randomBytes: Uint8Array): string => {
  if (randomBytes.length < SETUP_CODE_LENGTH) {
    throw new RangeError(`a setup code needs ${SETUP_CODE_LENGTH} random bytes`);
  }
  return Array.from(
    randomBytes.subarray(0, SETUP_CODE_LENGTH),
    (byte) => SETUP_CODE_ALPHABET[byte % SETUP_CODE_ALPHABET.length],
  ).join('');
};

export const normalizeSetupCode = (input: string): string => input.trim().toUpperCase();
