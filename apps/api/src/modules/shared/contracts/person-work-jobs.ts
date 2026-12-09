import { type MediaType } from '@/common/enums/media-type.enum';

export const NOTIFY_PERSON_WORK_JOB = 'notify-person-work';

export interface NotifyPersonWorkJobData {
  mediaType: MediaType;
  titleTmdbId: number;
}
