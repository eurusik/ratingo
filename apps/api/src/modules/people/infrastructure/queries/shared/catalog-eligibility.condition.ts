import { and, eq, notExists, sql, type SQL } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import * as schema from '@/database/schema';
import { EligibilityStatus, EvaluationContext } from '@/modules/catalog-policy/public';

export function notIneligibleCatalogTitle(db: PostgresJsDatabase<typeof schema>): SQL {
  return notExists(
    db
      .select({ one: sql`1` })
      .from(schema.mediaCatalogEvaluations)
      .innerJoin(
        schema.catalogPolicies,
        and(
          eq(schema.catalogPolicies.version, schema.mediaCatalogEvaluations.policyVersion),
          eq(schema.catalogPolicies.isActive, true),
        ),
      )
      .where(
        and(
          eq(schema.mediaCatalogEvaluations.mediaItemId, schema.mediaItems.id),
          eq(schema.mediaCatalogEvaluations.context, EvaluationContext.CATALOG),
          eq(schema.mediaCatalogEvaluations.status, EligibilityStatus.INELIGIBLE),
        ),
      ),
  );
}
