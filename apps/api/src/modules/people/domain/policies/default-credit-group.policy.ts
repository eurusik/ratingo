import { CREDIT_GROUP_VALUES, type CreditGroup } from '../constants/credit-group';
import { type PersonGroupSummary } from '../types/person-read.types';

import { knownForGroupOf } from './known-for.policy';

export function pickDefaultCreditGroup(
  knownForDepartment: string | null,
  groups: readonly PersonGroupSummary[],
): CreditGroup | null {
  const preferred = knownForGroupOf(knownForDepartment);
  if (preferred !== null && groups.some((summary) => summary.group === preferred)) {
    return preferred;
  }
  const largest = groups.reduce<PersonGroupSummary | null>(
    (best, summary) => (best === null || isBetterGroup(summary, best) ? summary : best),
    null,
  );
  return largest?.group ?? null;
}

function isBetterGroup(candidate: PersonGroupSummary, best: PersonGroupSummary): boolean {
  if (candidate.total !== best.total) {
    return candidate.total > best.total;
  }
  return CREDIT_GROUP_VALUES.indexOf(candidate.group) < CREDIT_GROUP_VALUES.indexOf(best.group);
}
