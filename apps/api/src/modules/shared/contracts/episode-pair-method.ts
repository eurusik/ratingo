export const PairMethod = {
  DATE_TITLE: 'date_title',
  DATE: 'date',
  TITLE: 'title',
  ORDER: 'order',
  SEGMENTS: 'segments',
  TWO_PART: 'two_part',
} as const;
export type PairMethodType = (typeof PairMethod)[keyof typeof PairMethod];

export const PAIR_METHODS = Object.values(PairMethod);
