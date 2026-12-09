import { and, eq, isNull, type SQL } from 'drizzle-orm';

import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import * as schema from '@/database/schema';
import { EligibilityStatus, EvaluationContext } from '@/modules/catalog-policy/public';

const titles = schema.mediaItems;
const policies = schema.catalogPolicies;
const evaluations = schema.mediaCatalogEvaluations;

export function activeCatalogPolicy(): SQL {
  return eq(policies.isActive, true);
}

export function activeCatalogEvaluationOfTitle(): SQL {
  return and(
    eq(evaluations.mediaItemId, titles.id),
    eq(evaluations.policyVersion, policies.version),
    eq(evaluations.context, EvaluationContext.CATALOG),
  ) as SQL;
}

export function readyEligibleTitle(): SQL {
  return and(
    isNull(titles.deletedAt),
    eq(titles.ingestionStatus, IngestionStatus.READY),
    eq(evaluations.status, EligibilityStatus.ELIGIBLE),
  ) as SQL;
}
