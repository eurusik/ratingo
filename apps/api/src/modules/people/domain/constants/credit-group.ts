export const CREDIT_GROUP = {
  ACTING: 'acting',
  DIRECTING: 'directing',
  WRITING: 'writing',
  CREATOR: 'creator',
} as const;

export type CreditGroup = (typeof CREDIT_GROUP)[keyof typeof CREDIT_GROUP];

export const CREDIT_GROUP_VALUES = Object.values(CREDIT_GROUP);
