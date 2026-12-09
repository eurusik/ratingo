import { and, eq, exists, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import * as schema from '@/database/schema';
import { EligibilityStatus, EvaluationContext } from '@/modules/catalog-policy/public';

const titles = schema.mediaItems;
const policies = schema.catalogPolicies;
const evaluations = schema.mediaCatalogEvaluations;

const NOTIFIABLE_EVALUATION_CONTEXTS = [EvaluationContext.CATALOG, EvaluationContext.UPCOMING];

function readyTitle(): SQL {
  return and(isNull(titles.deletedAt), eq(titles.ingestionStatus, IngestionStatus.READY)) as SQL;
}

function eligibleUnderActivePolicy(db: PostgresJsDatabase<typeof schema>): SQL {
  return exists(
    db
      .select({ one: sql`1` })
      .from(evaluations)
      .innerJoin(
        policies,
        and(eq(policies.version, evaluations.policyVersion), eq(policies.isActive, true)),
      )
      .where(
        and(
          eq(evaluations.mediaItemId, titles.id),
          inArray(evaluations.context, NOTIFIABLE_EVALUATION_CONTEXTS),
          eq(evaluations.status, EligibilityStatus.ELIGIBLE),
        ),
      ),
  );
}

export function readyEligibleTitle(db: PostgresJsDatabase<typeof schema>): SQL {
  return and(readyTitle(), eligibleUnderActivePolicy(db)) as SQL;
}
