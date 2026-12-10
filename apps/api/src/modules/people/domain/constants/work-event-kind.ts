export const WORK_EVENT_KIND = {
  ANNOUNCED: 'announced',
  DATE_SET: 'date_set',
  RELEASED: 'released',
} as const;

export type WorkEventKind = (typeof WORK_EVENT_KIND)[keyof typeof WORK_EVENT_KIND];
