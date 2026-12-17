import { createHash, timingSafeEqual } from 'node:crypto';

import type { FastifyRequest } from 'fastify';

export const INTERNAL_API_HEADER = 'x-ratingo-internal';

export type InternalRequestCheck = (req: FastifyRequest) => boolean;

const sha256 = (value: string): Buffer => createHash('sha256').update(value).digest();

export function buildInternalRequestCheck(secret: string | undefined): InternalRequestCheck {
  if (!secret) return () => false;
  const expected = sha256(secret);
  return (req) => {
    const header = req.headers[INTERNAL_API_HEADER];
    if (typeof header !== 'string' || !header) return false;
    return timingSafeEqual(sha256(header), expected);
  };
}
