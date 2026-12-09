import { MS_PER_DAY } from '@/common/constants';
import { MediaType } from '@/common/enums/media-type.enum';
import { startOfUtcDay, utcDateFromDayId } from '@/common/utils/date.util';

import { CREDIT_GROUP, type CreditGroup } from '../constants/credit-group';
import {
  NEW_WORK_MIN_TV_ACTING_EPISODES,
  NEW_WORK_RECENT_RELEASE_DAYS,
  PRE_RELEASE_CATALOG_STATUSES,
} from '../constants/new-work.constants';
import { type PersonCredit } from '../entities/person-credit';

import { isSelfAppearance } from './credit-classification.policy';

const ISO_CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export type NewWorkCredit = Pick<
  PersonCredit,
  | 'mediaType'
  | 'creditGroups'
  | 'character'
  | 'genreIds'
  | 'releaseDate'
  | 'episodeCount'
  | 'isBaseline'
>;

export interface NewWorkInput {
  credit: NewWorkCredit;
  isAdult: boolean;
  catalogStatus: string | null;
  now: Date;
}

export function isNewWork({ credit, isAdult, catalogStatus, now }: NewWorkInput): boolean {
  if (credit.isBaseline || isAdult) {
    return false;
  }
  const releaseMs = releaseDateMs(credit.releaseDate);
  if (!isReleaseCurrent(releaseMs, catalogStatus, now)) {
    return false;
  }
  return credit.creditGroups.some((group) => isNewWorkRole(credit, group, releaseMs, now));
}

export function isPreReleaseCatalogStatus(catalogStatus: string | null): boolean {
  return catalogStatus !== null && PRE_RELEASE_CATALOG_STATUSES.has(catalogStatus);
}

function isReleaseCurrent(
  releaseMs: number | null,
  catalogStatus: string | null,
  now: Date,
): boolean {
  if (releaseMs === null) {
    return isPreReleaseCatalogStatus(catalogStatus);
  }
  const earliestRecentMs = startOfUtcDay(now).getTime() - NEW_WORK_RECENT_RELEASE_DAYS * MS_PER_DAY;
  return releaseMs >= earliestRecentMs;
}

function isNewWorkRole(
  credit: NewWorkCredit,
  group: CreditGroup,
  releaseMs: number | null,
  now: Date,
): boolean {
  if (group !== CREDIT_GROUP.ACTING) {
    return true;
  }
  if (isSelfAppearance(credit)) {
    return false;
  }
  if (credit.mediaType !== MediaType.SHOW || !hasAired(releaseMs, now)) {
    return true;
  }
  return credit.episodeCount !== null && credit.episodeCount >= NEW_WORK_MIN_TV_ACTING_EPISODES;
}

function hasAired(releaseMs: number | null, now: Date): boolean {
  return releaseMs !== null && releaseMs <= now.getTime();
}

function releaseDateMs(releaseDate: string | null): number | null {
  const match = releaseDate === null ? null : ISO_CALENDAR_DATE.exec(releaseDate);
  if (match === null) {
    return null;
  }
  const releaseDay = utcDateFromDayId(match.slice(1).join(''));
  return releaseDay.toISOString().startsWith(releaseDate as string) ? releaseDay.getTime() : null;
}
