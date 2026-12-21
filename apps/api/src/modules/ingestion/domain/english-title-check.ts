import { MS_PER_DAY } from '@/common/constants';

import { ENGLISH_TITLE_RECHECK_DAYS } from './constants/english-title.constants';

const ENGLISH_TITLE_RECHECK_MS = ENGLISH_TITLE_RECHECK_DAYS * MS_PER_DAY;

export interface EnglishTitleCheck {
  originalTitle: string | null;
  checkedAt: Date | null;
}

export function isEnglishTitleCheckFresh(
  { originalTitle, checkedAt }: EnglishTitleCheck,
  currentOriginalTitle: string | null | undefined,
  nowMs: number,
): boolean {
  if (!checkedAt || originalTitle !== (currentOriginalTitle ?? null)) return false;
  const ageMs = nowMs - checkedAt.getTime();
  return ageMs >= 0 && ageMs < ENGLISH_TITLE_RECHECK_MS;
}
