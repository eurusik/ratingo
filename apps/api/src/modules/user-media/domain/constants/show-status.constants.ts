import { ShowStatus } from '@/common/enums/show-status.enum';

export const ONGOING_SHOW_STATUSES: ReadonlySet<string> = new Set([
  ShowStatus.RETURNING_SERIES,
  ShowStatus.IN_PRODUCTION,
]);
