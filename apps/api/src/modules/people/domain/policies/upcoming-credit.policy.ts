import { type PersonCredit } from '../entities/person-credit';

import { isPreReleaseCatalogStatus } from './new-work.policy';

export interface UpcomingCreditInput extends Pick<PersonCredit, 'releaseDate' | 'isBaseline'> {
  catalogStatus: string | null;
}

export function isUpcomingCredit(credit: UpcomingCreditInput, today: string): boolean {
  if (credit.releaseDate !== null) {
    return credit.releaseDate > today;
  }
  return !credit.isBaseline || isPreReleaseCatalogStatus(credit.catalogStatus);
}
