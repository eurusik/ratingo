import { MediaType } from '@/common/enums/media-type.enum';
import { PERSON_CREDIT_TYPE, type NormalizedPersonCredit } from '@/modules/shared/contracts';

import {
  CREATOR_JOBS,
  DIRECTING_JOBS,
  SELF_APPEARANCE_GENRE_IDS,
  SELF_CHARACTER_PATTERN,
  WRITING_JOBS,
} from '../constants/credit-classification.constants';
import { CREDIT_GROUP, type CreditGroup } from '../constants/credit-group';

export type GroupableCredit = Pick<NormalizedPersonCredit, 'mediaType' | 'creditType' | 'job'>;

export type AppearanceCredit = Pick<NormalizedPersonCredit, 'character' | 'genreIds'>;

export type FilterableCredit = GroupableCredit &
  AppearanceCredit &
  Pick<NormalizedPersonCredit, 'isAdult'>;

export function creditGroupOf(credit: GroupableCredit): CreditGroup | null {
  if (credit.creditType === PERSON_CREDIT_TYPE.CAST) {
    return CREDIT_GROUP.ACTING;
  }
  const job = credit.job?.trim().toLowerCase();
  if (!job) {
    return null;
  }
  if (DIRECTING_JOBS.has(job)) {
    return CREDIT_GROUP.DIRECTING;
  }
  if (WRITING_JOBS.has(job)) {
    return CREDIT_GROUP.WRITING;
  }
  if (CREATOR_JOBS.has(job) && credit.mediaType === MediaType.SHOW) {
    return CREDIT_GROUP.CREATOR;
  }
  return null;
}

export function isSelfAppearance(credit: AppearanceCredit): boolean {
  return isSelfCharacter(credit.character) || isTalkOrNewsTitle(credit.genreIds);
}

export function isDroppedCredit(credit: FilterableCredit): boolean {
  if (credit.isAdult) {
    return true;
  }
  return credit.creditType === PERSON_CREDIT_TYPE.CAST && isSelfAppearance(credit);
}

function isSelfCharacter(character: string | null): boolean {
  return character !== null && SELF_CHARACTER_PATTERN.test(character.trim());
}

function isTalkOrNewsTitle(genreIds: readonly number[]): boolean {
  return genreIds.some((genreId) => SELF_APPEARANCE_GENRE_IDS.has(genreId));
}
