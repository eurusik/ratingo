export const TitleRefreshStatus = {
  RUNNING: 'running',
  UPDATED: 'updated',
  NOT_ON_SOURCE: 'not_on_source',
  FAILED: 'failed',
} as const;

export type TitleRefreshStatusType = (typeof TitleRefreshStatus)[keyof typeof TitleRefreshStatus];
