import { type PersonCreditKey } from './person-credit-key';

export function buildNotifyPersonWorkJobId({ mediaType, titleTmdbId }: PersonCreditKey): string {
  return `notify-person-work_${mediaType}_${titleTmdbId}`;
}
