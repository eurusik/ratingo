import { type ConfigService } from '@nestjs/config';

import * as fc from 'fast-check';
import { type FastifyRequest } from 'fastify';

import { VISITOR_KIND } from '@/common/enums/visitor-kind.enum';
import { INTERNAL_API_HEADER } from '@/common/request/internal-request';

import { RequestVisitorKindResolver, VISITOR_KIND_HEADER } from './request-visitor-kind.resolver';

const SECRET = 'internal-secret-with-enough-length';

const resolverWith = (secret: string | undefined) =>
  new RequestVisitorKindResolver({ get: () => secret } as unknown as ConfigService);

const requestWith = (headers: Record<string, string | string[]>) =>
  ({ headers }) as unknown as FastifyRequest;

describe('RequestVisitorKindResolver', () => {
  const resolver = resolverWith(SECRET);

  it.each(Object.values(VISITOR_KIND))('trusts %s from the storefront server', (visitor) => {
    const request = requestWith({ [INTERNAL_API_HEADER]: SECRET, [VISITOR_KIND_HEADER]: visitor });
    expect(resolver.resolve(request)).toBe(visitor);
  });

  it('treats a claim without the internal secret as a person', () => {
    const request = requestWith({ [VISITOR_KIND_HEADER]: VISITOR_KIND.AI_TRAINING });
    expect(resolver.resolve(request)).toBe(VISITOR_KIND.HUMAN);
  });

  it('treats a claim with a wrong secret as a person', () => {
    const request = requestWith({
      [INTERNAL_API_HEADER]: 'wrong',
      [VISITOR_KIND_HEADER]: VISITOR_KIND.OTHER_BOT,
    });
    expect(resolver.resolve(request)).toBe(VISITOR_KIND.HUMAN);
  });

  it('treats an internal request without a claim as a person', () => {
    expect(resolver.resolve(requestWith({ [INTERNAL_API_HEADER]: SECRET }))).toBe(
      VISITOR_KIND.HUMAN,
    );
  });

  it('ignores every claim when no secret is configured', () => {
    const request = requestWith({
      [INTERNAL_API_HEADER]: SECRET,
      [VISITOR_KIND_HEADER]: VISITOR_KIND.AI_TRAINING,
    });
    expect(resolverWith(undefined).resolve(request)).toBe(VISITOR_KIND.HUMAN);
  });

  it('treats a claim in another letter case as a person', () => {
    const request = requestWith({
      [INTERNAL_API_HEADER]: SECRET,
      [VISITOR_KIND_HEADER]: 'AI_TRAINING',
    });
    expect(resolver.resolve(request)).toBe(VISITOR_KIND.HUMAN);
  });

  it('treats a repeated header as a person', () => {
    const request = requestWith({
      [INTERNAL_API_HEADER]: SECRET,
      [VISITOR_KIND_HEADER]: ['ai_training', 'other_bot'],
    });
    expect(resolver.resolve(request)).toBe(VISITOR_KIND.HUMAN);
  });

  it('never returns anything but a person for an unknown claim', () => {
    fc.assert(
      fc.property(
        fc.string().filter((value) => !(Object.values(VISITOR_KIND) as string[]).includes(value)),
        (claim) => {
          const request = requestWith({
            [INTERNAL_API_HEADER]: SECRET,
            [VISITOR_KIND_HEADER]: claim,
          });
          expect(resolver.resolve(request)).toBe(VISITOR_KIND.HUMAN);
        },
      ),
    );
  });
});
