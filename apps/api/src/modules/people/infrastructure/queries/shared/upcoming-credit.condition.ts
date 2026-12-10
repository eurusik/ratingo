import { inArray, sql, type SQL } from 'drizzle-orm';

import * as schema from '@/database/schema';
import { PRE_RELEASE_CATALOG_STATUSES } from '@/modules/people/domain/constants/new-work.constants';

import { catalogTitleStatus } from './catalog-title.conditions';

export function upcomingCreditCondition(today: string): SQL {
  const { releaseDate, isBaseline } = schema.personCredits;
  const preRelease = inArray(catalogTitleStatus, [...PRE_RELEASE_CATALOG_STATUSES]);
  return sql`(${releaseDate} > ${today} OR (${releaseDate} IS NULL AND (${isBaseline} = false OR ${preRelease})))`;
}
