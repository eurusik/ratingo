import { MediaType } from '@/common/enums/media-type.enum';

import {
  MIN_TV_EPISODES_FOR_ROLE,
  UNCREDITED_CHARACTER_MARK,
} from '../constants/credit-classification.constants';
import { CREDIT_GROUP, type CreditGroup } from '../constants/credit-group';
import { type PersonCredit } from '../entities/person-credit';

export type CountableCredit = Pick<
  PersonCredit,
  'mediaType' | 'releaseDate' | 'episodeCount' | 'character'
>;

export function isReleasedCredit(
  credit: Pick<CountableCredit, 'releaseDate'>,
  today: string,
): boolean {
  return credit.releaseDate !== null && credit.releaseDate <= today;
}

export function isEpisodicIn(
  credit: Pick<CountableCredit, 'mediaType' | 'episodeCount'>,
  group: CreditGroup,
): boolean {
  return (
    group !== CREDIT_GROUP.CREATOR &&
    credit.mediaType === MediaType.SHOW &&
    credit.episodeCount !== null &&
    credit.episodeCount < MIN_TV_EPISODES_FOR_ROLE
  );
}

export function isUncreditedIn(
  credit: Pick<CountableCredit, 'character'>,
  group: CreditGroup,
): boolean {
  return (
    group === CREDIT_GROUP.ACTING &&
    (credit.character?.toLowerCase().includes(UNCREDITED_CHARACTER_MARK) ?? false)
  );
}

export function isCountableIn(credit: CountableCredit, group: CreditGroup, today: string): boolean {
  return (
    isReleasedCredit(credit, today) &&
    !isEpisodicIn(credit, group) &&
    !isUncreditedIn(credit, group)
  );
}
