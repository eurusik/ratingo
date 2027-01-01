import { MS_PER_DAY } from '@/common/constants';

export const TITLE_STILLS_ENQUEUE_CHUNK_SIZE = 500;
export const TITLE_STILLS_JOB_PRIORITY = 10;

const TITLE_STILLS_REFRESH_DAYS = 180;

export function titleStillsStaleBefore(now: Date): Date {
  return new Date(now.getTime() - TITLE_STILLS_REFRESH_DAYS * MS_PER_DAY);
}
