import { type PersonCredit } from '../entities/person-credit';

export function isUpcomingCredit(
  credit: Pick<PersonCredit, 'releaseDate' | 'isBaseline'>,
  today: string,
): boolean {
  return credit.releaseDate === null ? !credit.isBaseline : credit.releaseDate > today;
}
