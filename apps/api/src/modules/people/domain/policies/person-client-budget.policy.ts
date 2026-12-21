import { VISITOR_KIND, type VisitorKind } from '@/common/enums/visitor-kind.enum';

import { PERSON_INTERACTIVE_SYNCS_PER_CLIENT_PER_MINUTE } from '../constants/person-tmdb-budget.constants';

const IPV6_GROUPS = 8;
const IPV6_NETWORK_GROUPS = 4;
const IPV4_MAPPED_PREFIX = ['0', '0', '0', '0', '0', 'ffff'];
const LEADING_ZEROS = /^0+(?=.)/;
const OCTET_BITS = 8;
const OCTET_MASK = 0xff;
const HEX_RADIX = 16;

function hextetsOfDotted(group: string): string[] {
  const [a, b, c, d] = group.split('.').map(Number);
  return [((a << OCTET_BITS) | b).toString(HEX_RADIX), ((c << OCTET_BITS) | d).toString(HEX_RADIX)];
}

function groupsOf(half: string): string[] {
  return half
    ? half.split(':').flatMap((group) => (group.includes('.') ? hextetsOfDotted(group) : [group]))
    : [];
}

function ipv6Groups(address: string): string[] {
  const halves = address.toLowerCase().split('%')[0].split('::');
  const headGroups = groupsOf(halves[0]).map((group) => group.replace(LEADING_ZEROS, ''));
  if (halves.length === 1) {
    return headGroups;
  }
  const tailGroups = groupsOf(halves[1]).map((group) => group.replace(LEADING_ZEROS, ''));
  const missing = IPV6_GROUPS - headGroups.length - tailGroups.length;
  return [...headGroups, ...Array<string>(missing).fill('0'), ...tailGroups];
}

const octetsOfHextet = (hextet: string): number[] => {
  const value = parseInt(hextet, HEX_RADIX);
  return [value >>> OCTET_BITS, value & OCTET_MASK];
};

function ipv4OfHextets(high: string, low: string): string {
  return [...octetsOfHextet(high), ...octetsOfHextet(low)].join('.');
}

export function clientBudgetKeyOf(clientIp: string): string {
  if (!clientIp.includes(':')) {
    return clientIp;
  }
  const groups = ipv6Groups(clientIp);
  if (IPV4_MAPPED_PREFIX.every((group, index) => groups[index] === group)) {
    return ipv4OfHextets(groups[6], groups[7]);
  }
  return `${groups.slice(0, IPV6_NETWORK_GROUPS).join(':')}::/64`;
}

export function isClientBudgeted(kind: VisitorKind): boolean {
  return kind === VISITOR_KIND.HUMAN;
}

export function isOverClientSyncBudget(syncsTakenThisMinute: number): boolean {
  return syncsTakenThisMinute > PERSON_INTERACTIVE_SYNCS_PER_CLIENT_PER_MINUTE;
}
