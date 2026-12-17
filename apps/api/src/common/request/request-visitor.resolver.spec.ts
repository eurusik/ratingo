import { type ConfigService } from '@nestjs/config';

import * as fc from 'fast-check';
import { type FastifyRequest } from 'fastify';

import { VISITOR_KIND } from '@/common/enums/visitor-kind.enum';
import { INTERNAL_API_HEADER } from '@/common/request/internal-request';
import { UNKNOWN_VISITOR } from '@/common/types/visitor.types';

import {
  CLIENT_IP_HEADER,
  RequestVisitorResolver,
  VISITOR_KIND_HEADER,
} from './request-visitor.resolver';

const SECRET = 'internal-secret-with-enough-length';
const CLIENT_IP = '35.209.221.99';

const resolverWith = (secret: string | undefined) =>
  new RequestVisitorResolver({ get: () => secret } as unknown as ConfigService);

const requestWith = (headers: Record<string, string | string[]>) =>
  ({ headers }) as unknown as FastifyRequest;

const fromStorefront = (headers: Record<string, string | string[]>) =>
  requestWith({ [INTERNAL_API_HEADER]: SECRET, ...headers });

describe('RequestVisitorResolver', () => {
  const resolver = resolverWith(SECRET);

  it.each(Object.values(VISITOR_KIND))('trusts %s from the storefront server', (kind) => {
    expect(resolver.resolve(fromStorefront({ [VISITOR_KIND_HEADER]: kind })).kind).toBe(kind);
  });

  it.each([CLIENT_IP, '2001:db8::1', '::ffff:10.0.0.1'])(
    'trusts the client address %s from the storefront server',
    (clientIp) => {
      expect(resolver.resolve(fromStorefront({ [CLIENT_IP_HEADER]: clientIp })).clientIp).toBe(
        clientIp,
      );
    },
  );

  it('treats an internal request without claims as an unknown person', () => {
    expect(resolver.resolve(fromStorefront({}))).toEqual(UNKNOWN_VISITOR);
  });

  it('ignores claims without the internal secret', () => {
    const request = requestWith({
      [VISITOR_KIND_HEADER]: VISITOR_KIND.AI_TRAINING,
      [CLIENT_IP_HEADER]: CLIENT_IP,
    });
    expect(resolver.resolve(request)).toEqual(UNKNOWN_VISITOR);
  });

  it('ignores claims with a wrong secret', () => {
    const request = requestWith({
      [INTERNAL_API_HEADER]: 'wrong',
      [VISITOR_KIND_HEADER]: VISITOR_KIND.OTHER_BOT,
      [CLIENT_IP_HEADER]: CLIENT_IP,
    });
    expect(resolver.resolve(request)).toEqual(UNKNOWN_VISITOR);
  });

  it('ignores every claim when no secret is configured', () => {
    const request = fromStorefront({
      [VISITOR_KIND_HEADER]: VISITOR_KIND.AI_TRAINING,
      [CLIENT_IP_HEADER]: CLIENT_IP,
    });
    expect(resolverWith(undefined).resolve(request)).toEqual(UNKNOWN_VISITOR);
  });

  it.each([
    ['another letter case', { [VISITOR_KIND_HEADER]: 'AI_TRAINING' }],
    ['a repeated header', { [VISITOR_KIND_HEADER]: ['ai_training', 'other_bot'] }],
  ])('treats a kind in %s as a person', (_name, headers) => {
    expect(resolver.resolve(fromStorefront(headers)).kind).toBe(VISITOR_KIND.HUMAN);
  });

  it.each(['', 'unknown', '35.209.221.99, 10.0.0.1', '999.1.1.1', 'localhost'])(
    'drops a client address that is not one IP: %p',
    (clientIp) => {
      expect(
        resolver.resolve(fromStorefront({ [CLIENT_IP_HEADER]: clientIp })).clientIp,
      ).toBeNull();
    },
  );

  it('never returns anything but a person for an unknown kind', () => {
    fc.assert(
      fc.property(
        fc.string().filter((value) => !(Object.values(VISITOR_KIND) as string[]).includes(value)),
        (claim) => {
          expect(resolver.resolve(fromStorefront({ [VISITOR_KIND_HEADER]: claim })).kind).toBe(
            VISITOR_KIND.HUMAN,
          );
        },
      ),
    );
  });

  it('pins the headers the storefront sends', () => {
    expect([VISITOR_KIND_HEADER, CLIENT_IP_HEADER]).toEqual([
      'x-ratingo-visitor-kind',
      'x-ratingo-client-ip',
    ]);
  });

  it('pins the kinds the storefront sends', () => {
    expect(Object.values(VISITOR_KIND)).toEqual([
      'human',
      'search',
      'ai_search',
      'ai_training',
      'other_bot',
    ]);
  });
});
