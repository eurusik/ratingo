export const PERSON_WORK_KIND = {
  ANNOUNCED: 'announced',
} as const;

export type PersonWorkKind = (typeof PERSON_WORK_KIND)[keyof typeof PERSON_WORK_KIND];

export const NOTIFICATION_PEOPLE_LIMIT = 3;

export const PERSON_WORK_NOTIFY_WINDOW_DAYS = 30;

export const PERSON_WORK_SWEEP_TITLE_LIMIT = 500;
