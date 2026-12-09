import { isNull, or, sql, type AnyColumn, type SQL } from 'drizzle-orm';

export function matchesFollowedRoles(creditGroups: AnyColumn, notifyGroups: AnyColumn): SQL {
  return or(isNull(notifyGroups), sql`${creditGroups} && ${notifyGroups}`) as SQL;
}
