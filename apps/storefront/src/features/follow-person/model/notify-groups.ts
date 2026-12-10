import type { CreditGroup, NotifyGroups } from '@/shared/api';

export function isNotified(notifyGroups: NotifyGroups, group: CreditGroup): boolean {
  return notifyGroups === null || notifyGroups.includes(group);
}

export function isLastNotified(
  notifyGroups: NotifyGroups,
  available: readonly CreditGroup[],
  group: CreditGroup,
): boolean {
  const notified = available.filter((candidate) => isNotified(notifyGroups, candidate));
  return notified.length === 1 && notified[0] === group;
}

export function withGroupNotified(
  notifyGroups: NotifyGroups,
  available: readonly CreditGroup[],
  group: CreditGroup,
  isOn: boolean,
): NotifyGroups {
  const current = notifyGroups ?? available;
  const next = isOn
    ? [...current.filter((candidate) => candidate !== group), group]
    : current.filter((candidate) => candidate !== group);
  if (!available.some((candidate) => next.includes(candidate))) return notifyGroups;
  return available.every((candidate) => next.includes(candidate)) ? null : next;
}
