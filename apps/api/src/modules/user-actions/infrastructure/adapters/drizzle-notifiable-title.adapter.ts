import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, eq, isNull } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import { firstOrUndefined } from '@/common/utils/array.utils';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { EligibilityStatus, EvaluationContext } from '@/modules/catalog-policy/public';
import { type PersonWorkTitle } from '@/modules/user-actions/domain/entities/user-notification.entity';
import { type INotifiableTitlePort } from '@/modules/user-actions/domain/ports/notifiable-title.port';

@Injectable()
export class DrizzleNotifiableTitleAdapter implements INotifiableTitlePort {
  private readonly logger = new Logger(DrizzleNotifiableTitleAdapter.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  findNotifiableMediaItemId(title: PersonWorkTitle): Promise<string | null> {
    return withDbError(
      'find notifiable person work title',
      this.logger,
      async () => {
        const row = firstOrUndefined(
          await this.db
            .select({ id: schema.mediaItems.id })
            .from(schema.mediaItems)
            .innerJoin(schema.catalogPolicies, eq(schema.catalogPolicies.isActive, true))
            .innerJoin(
              schema.mediaCatalogEvaluations,
              and(
                eq(schema.mediaCatalogEvaluations.mediaItemId, schema.mediaItems.id),
                eq(schema.mediaCatalogEvaluations.policyVersion, schema.catalogPolicies.version),
                eq(schema.mediaCatalogEvaluations.context, EvaluationContext.CATALOG),
              ),
            )
            .where(
              and(
                eq(schema.mediaItems.type, title.mediaType),
                eq(schema.mediaItems.tmdbId, title.titleTmdbId),
                isNull(schema.mediaItems.deletedAt),
                eq(schema.mediaItems.ingestionStatus, IngestionStatus.READY),
                eq(schema.mediaCatalogEvaluations.status, EligibilityStatus.ELIGIBLE),
              ),
            )
            .limit(1),
        );
        return row?.id ?? null;
      },
      { ...title },
    );
  }
}
