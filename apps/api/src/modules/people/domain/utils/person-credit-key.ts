import { type PersonCredit } from '../entities/person-credit';

export type PersonCreditKey = Pick<PersonCredit, 'mediaType' | 'titleTmdbId'>;

export function personCreditKeyOf(credit: PersonCreditKey): string {
  return `${credit.mediaType}_${credit.titleTmdbId}`;
}

export function comparePersonCreditKeys(a: PersonCreditKey, b: PersonCreditKey): number {
  if (a.mediaType !== b.mediaType) {
    return a.mediaType < b.mediaType ? -1 : 1;
  }
  return a.titleTmdbId - b.titleTmdbId;
}
