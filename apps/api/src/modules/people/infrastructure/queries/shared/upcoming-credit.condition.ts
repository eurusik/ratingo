import { sql, type SQL } from 'drizzle-orm';

import * as schema from '@/database/schema';

export function upcomingCreditCondition(today: string): SQL {
  return sql`(${schema.personCredits.releaseDate} > ${today} OR (${schema.personCredits.releaseDate} IS NULL AND ${schema.personCredits.isBaseline} = false))`;
}
