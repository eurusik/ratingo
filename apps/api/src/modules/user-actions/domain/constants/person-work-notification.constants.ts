export const PERSON_WORK_KIND = {
  ANNOUNCED: 'announced',
} as const;

export type PersonWorkKind = (typeof PERSON_WORK_KIND)[keyof typeof PERSON_WORK_KIND];

export const NOTIFICATION_PEOPLE_LIMIT = 3;
