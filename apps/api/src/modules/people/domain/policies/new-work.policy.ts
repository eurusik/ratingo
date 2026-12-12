import { MS_PER_DAY } from '@/common/constants';
import { MediaType } from '@/common/enums/media-type.enum';
import { startOfUtcDay, utcDateFromDayId } from '@/common/utils/date.util';

import { MIN_TV_EPISODES_FOR_ROLE } from '../constants/credit-classification.constants';
import { CREDIT_GROUP, type CreditGroup } from '../constants/credit-group';
import {
  NEW_WORK_RECENT_RELEASE_DAYS,
  PRE_RELEASE_CATALOG_STATUSES,
} from '../constants/new-work.constants';
import { type PersonCredit } from '../entities/person-credit';

import { isSelfAppearance } from './credit-classification.policy';

const ISO_CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/;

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
  nextAiring: string | null;
  now: Date;
}

export function isNewWork(input: NewWorkInput): boolean {
  const { credit, isAdult, catalogStatus, now } = input;
  if (credit.isBaseline || isAdult) {
    return false;
  }
  const releaseMs = releaseDateMs(credit.releaseDate);
  if (!isReleaseCurrent(releaseMs, catalogStatus, now) && !hasUpcomingAiring(input)) {
    return false;
  }
  const aired = hasAired(releaseMs, now);
  return credit.creditGroups.some((group) => isNewWorkRole(credit, group, aired));
}

export function newWorkReleaseDate(input: NewWorkInput): string | null {
  const releaseMs = releaseDateMs(input.credit.releaseDate);
  if (releaseMs !== null && isRecentOrUpcoming(releaseMs, input.now)) {
    return input.credit.releaseDate;
  }
  return hasUpcomingAiring(input) ? input.nextAiring : input.credit.releaseDate;
}

export function isPreReleaseCatalogStatus(catalogStatus: string | null): boolean {
  return catalogStatus !== null && PRE_RELEASE_CATALOG_STATUSES.has(catalogStatus);
}

function hasUpcomingAiring({ credit, nextAiring, now }: NewWorkInput): boolean {
  if (credit.mediaType !== MediaType.SHOW) {
    return false;
  }
  const airingMs = releaseDateMs(nextAiring);
  return airingMs !== null && airingMs >= startOfUtcDay(now).getTime();
}

function isReleaseCurrent(
  releaseMs: number | null,
  catalogStatus: string | null,
  now: Date,
): boolean {
  if (releaseMs === null) {
    return isPreReleaseCatalogStatus(catalogStatus);
  }
  return isRecentOrUpcoming(releaseMs, now);
}

function isRecentOrUpcoming(releaseMs: number, now: Date): boolean {
  const earliestRecentMs = startOfUtcDay(now).getTime() - NEW_WORK_RECENT_RELEASE_DAYS * MS_PER_DAY;
  return releaseMs >= earliestRecentMs;
}

function isNewWorkRole(credit: NewWorkCredit, group: CreditGroup, aired: boolean): boolean {
  if (group !== CREDIT_GROUP.ACTING) {
    return true;
  }
  if (isSelfAppearance(credit)) {
    return false;
  }
  if (credit.mediaType !== MediaType.SHOW || !aired) {
    return true;
  }
  return credit.episodeCount !== null && credit.episodeCount >= MIN_TV_EPISODES_FOR_ROLE;
}

function hasAired(releaseMs: number | null, now: Date): boolean {
  return releaseMs !== null && releaseMs <= now.getTime();
}

function releaseDateMs(releaseDate: string | null): number | null {
  if (releaseDate === null || !ISO_CALENDAR_DATE.test(releaseDate)) {
    return null;
  }
  const releaseDay = utcDateFromDayId(releaseDate.replace(/-/g, ''));
  return isSameCalendarDay(releaseDay, releaseDate) ? releaseDay.getTime() : null;
}

function isSameCalendarDay(day: Date, calendarDate: string): boolean {
  return day.toISOString().startsWith(calendarDate);
}
