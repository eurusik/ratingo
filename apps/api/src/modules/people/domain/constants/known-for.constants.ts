import { CREDIT_GROUP, type CreditGroup } from './credit-group';

export const KNOWN_FOR_LIMIT = 12;

export const KNOWN_FOR_DEPARTMENT_GROUP: ReadonlyMap<string, CreditGroup> = new Map([
  ['Acting', CREDIT_GROUP.ACTING],
  ['Directing', CREDIT_GROUP.DIRECTING],
  ['Writing', CREDIT_GROUP.WRITING],
  ['Creator', CREDIT_GROUP.CREATOR],
]);

export const KNOWN_FOR_SCORING = {
  QUALITY_PRIOR_VOTES: 100,
  QUALITY_PRIOR_AVERAGE: 6.5,
  BILLING_HALF_WEIGHT_ORDER: 3,
  EPISODE_HALF_SHARE_COUNT: 10,
} as const;
