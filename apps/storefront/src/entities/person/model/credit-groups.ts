import type { CreditGroup, PersonGroupSummary } from '@/shared/api';
import { formatCount, interpolate, type Dictionary, type Locale } from '@/shared/i18n';

const GROUP_RANK: Readonly<Record<CreditGroup, number>> = {
  directing: 0,
  writing: 1,
  creator: 2,
  acting: 3,
};

export function orderCreditGroups<T extends Pick<PersonGroupSummary, 'group' | 'total'>>(
  groups: readonly T[],
  defaultGroup: CreditGroup | null,
): T[] {
  const isDefault = (summary: T) => Number(summary.group === defaultGroup);
  return [...groups].sort(
    (left, right) =>
      isDefault(right) - isDefault(left) ||
      right.total - left.total ||
      GROUP_RANK[left.group] - GROUP_RANK[right.group],
  );
}

export function creditGroupHint(
  { group, total, upcoming }: Pick<PersonGroupSummary, 'group' | 'total' | 'upcoming'>,
  dict: Dictionary,
  locale: Locale,
): string {
  const forms = group === 'acting' ? dict.person.roles : dict.person.credits;
  const credits = formatCount(total, forms, locale);
  return upcoming > 0 ? interpolate(dict.person.withUpcoming, { credits, upcoming }) : credits;
}
