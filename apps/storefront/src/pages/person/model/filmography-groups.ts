import { orderCreditGroups } from '@/entities/person';
import type { CreditGroup, PersonCredit, PersonGroupSummary } from '@/shared/api';

function shownElsewhereIn(group: CreditGroup, hidden: readonly PersonCredit[]) {
  const inGroup = hidden.filter((credit) => credit.creditGroups.includes(group));
  return {
    total: inGroup.length,
    movies: inGroup.filter((credit) => credit.mediaType === 'movie').length,
    shows: inGroup.filter((credit) => credit.mediaType === 'show').length,
  };
}

export function filmographyGroups(
  groups: readonly PersonGroupSummary[],
  defaultGroup: CreditGroup | null,
  hidden: readonly PersonCredit[],
): PersonGroupSummary[] {
  const visible = groups
    .map((summary) => {
      const elsewhere = shownElsewhereIn(summary.group, hidden);
      return {
        ...summary,
        total: Math.max(0, summary.total - elsewhere.total),
        movies: Math.max(0, summary.movies - elsewhere.movies),
        shows: Math.max(0, summary.shows - elsewhere.shows),
      };
    })
    .filter((summary) => summary.total > 0);
  return orderCreditGroups(visible, defaultGroup);
}
