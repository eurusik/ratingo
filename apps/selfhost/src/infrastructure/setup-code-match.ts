import { timingSafeEqual } from 'node:crypto';

import { normalizeSetupCode } from '../domain/setup-code';

export const matchesSetupCode =
  (expected: string) =>
  (given: string): boolean => {
    const a = Buffer.from(normalizeSetupCode(expected));
    const b = Buffer.from(normalizeSetupCode(given));
    return a.length === b.length && timingSafeEqual(a, b);
  };
