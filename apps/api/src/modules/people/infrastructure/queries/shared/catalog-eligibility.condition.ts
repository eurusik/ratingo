import { and, eq, exists, notExists, or, sql, type SQL } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import * as schema from '@/database/schema';
import {
  EligibilityStatus,
  type EligibilityStatusType,
  EvaluationContext,
  type EvaluationContextType,
} from '@/modules/catalog-policy/public';

type Database = PostgresJsDatabase<typeof schema>;

const evaluations = schema.mediaCatalogEvaluations;
const policies = schema.catalogPolicies;

function activeEvaluationOfTitle(
  db: Database,
  context: EvaluationContextType,
  status: EligibilityStatusType,
) {
  return db
    .select({ one: sql`1` })
    .from(evaluations)
    .innerJoin(
      policies,
      and(eq(policies.version, evaluations.policyVersion), eq(policies.isActive, true)),
    )
    .where(
      and(
        eq(evaluations.mediaItemId, schema.mediaItems.id),
        eq(evaluations.context, context),
        eq(evaluations.status, status),
      ),
    );
}

export function notIneligibleCatalogTitle(db: Database): SQL {
  return notExists(
    activeEvaluationOfTitle(db, EvaluationContext.CATALOG, EligibilityStatus.INELIGIBLE),
  );
}

export function shownCatalogOrUpcomingTitle(db: Database): SQL {
  return or(
    notIneligibleCatalogTitle(db),
    exists(activeEvaluationOfTitle(db, EvaluationContext.UPCOMING, EligibilityStatus.ELIGIBLE)),
  ) as SQL;
}
