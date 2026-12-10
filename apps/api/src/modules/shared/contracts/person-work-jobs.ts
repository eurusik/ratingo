import { type MediaType } from '@/common/enums/media-type.enum';

export const NOTIFY_PERSON_WORK_JOB = 'notify-person-work';

export const PERSON_WORK_NOTIFY_WINDOW_DAYS = 30;

export interface NotifyPersonWorkJobData {
  mediaType: MediaType;
  titleTmdbId: number;
}
