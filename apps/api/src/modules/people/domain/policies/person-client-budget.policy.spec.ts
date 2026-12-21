import * as fc from 'fast-check';

import { PERSON_INTERACTIVE_SYNCS_PER_CLIENT_PER_MINUTE } from '../constants/person-tmdb-budget.constants';

import { VISITOR_KIND } from '@/common/enums/visitor-kind.enum';

import {
  clientBudgetKeyOf,
  isClientBudgeted,
  isOverClientSyncBudget,
} from './person-client-budget.policy';

const hextet = fc.integer({ min: 0, max: 0xffff }).map((value) => value.toString(16));
const ipv6Arb = fc.array(hextet, { minLength: 8, maxLength: 8 });
const ipv4Arb = fc
  .array(fc.integer({ min: 0, max: 255 }), { minLength: 4, maxLength: 4 })
  .map((octets) => octets.join('.'));

describe('clientBudgetKeyOf', () => {
  it('counts an IPv4 client by its address', () => {
    fc.assert(fc.property(ipv4Arb, (ip) => expect(clientBudgetKeyOf(ip)).toBe(ip)));
  });

  it('counts an IPv4-mapped IPv6 client as the IPv4 address', () => {
    fc.assert(fc.property(ipv4Arb, (ip) => expect(clientBudgetKeyOf(`::ffff:${ip}`)).toBe(ip)));
  });

  it('puts every address of one IPv6 /64 under one key', () => {
    fc.assert(
      fc.property(ipv6Arb, ipv6Arb, (left, right) => {
        const sameNetwork = [...left.slice(0, 4), ...right.slice(4)];
        expect(clientBudgetKeyOf(sameNetwork.join(':'))).toBe(clientBudgetKeyOf(left.join(':')));
      }),
    );
  });

  it('keeps IPv6 networks that differ in the first 64 bits apart', () => {
    fc.assert(
      fc.property(ipv6Arb, ipv6Arb, (left, right) => {
        fc.pre(
          left
            .slice(0, 4)
            .map((g) => parseInt(g, 16))
            .join() !==
            right
              .slice(0, 4)
              .map((g) => parseInt(g, 16))
              .join(),
        );
        expect(clientBudgetKeyOf(left.join(':'))).not.toBe(clientBudgetKeyOf(right.join(':')));
      }),
    );
  });

  it.each([
    ['2001:db8:85a3::8a2e:370:7334', '2001:db8:85a3:0::/64'],
    ['2001:DB8:85A3:0000:0000:8A2E:0370:7334', '2001:db8:85a3:0::/64'],
    ['::1', '0:0:0:0::/64'],
    ['2001:db8::', '2001:db8:0:0::/64'],
    ['fe80::1:2:3:4', 'fe80:0:0:0::/64'],
    ['fe80::1%eth0', 'fe80:0:0:0::/64'],
    ['2001:0db8:0001::1', '2001:db8:1:0::/64'],
    ['::', '0:0:0:0::/64'],
  ])('reads the compressed address %s as the network %s', (ip, key) => {
    expect(clientBudgetKeyOf(ip)).toBe(key);
  });
});

describe('clientBudgetKeyOf for IPv4 written as IPv6', () => {
  it('counts every IPv4-mapped spelling as the IPv4 address', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 255 }), { minLength: 4, maxLength: 4 }),
        ([a, b, c, d]) => {
          const dotted = `${a}.${b}.${c}.${d}`;
          const hex = (high: number, low: number): string => ((high << 8) | low).toString(16);
          expect(clientBudgetKeyOf(`::ffff:${hex(a, b)}:${hex(c, d)}`)).toBe(dotted);
          expect(clientBudgetKeyOf(`0:0:0:0:0:ffff:${dotted}`)).toBe(dotted);
          expect(clientBudgetKeyOf(`::FFFF:${dotted}`)).toBe(dotted);
        },
      ),
    );
  });
});

describe('isClientBudgeted', () => {
  it.each([
    [VISITOR_KIND.HUMAN, true],
    [VISITOR_KIND.SEARCH, false],
    [VISITOR_KIND.AI_SEARCH, false],
    [VISITOR_KIND.AI_TRAINING, false],
    [VISITOR_KIND.OTHER_BOT, false],
  ])('%s is limited per address: %s', (kind, expected) => {
    expect(isClientBudgeted(kind)).toBe(expected);
  });
});

describe('isOverClientSyncBudget', () => {
  it('allows exactly the budget per minute and nothing more', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 10_000 }), (taken) => {
        expect(isOverClientSyncBudget(taken)).toBe(
          taken > PERSON_INTERACTIVE_SYNCS_PER_CLIENT_PER_MINUTE,
        );
      }),
    );
  });
});
