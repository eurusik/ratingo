import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, asc, eq, gte, isNull, min } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { PERSON_WORK_KIND } from '@/modules/user-actions/domain/constants/person-work-notification.constants';
import { type PersonWorkTitle } from '@/modules/user-actions/domain/entities/user-notification.entity';

const events = schema.personWorkEvents;

@Injectable()
export class TitlesWithUnclaimedPersonWorkQuery {
  private readonly logger = new Logger(TitlesWithUnclaimedPersonWorkQuery.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async execute(since: Date, limit: number): Promise<PersonWorkTitle[]> {
    return withDbError(
      'find titles with unclaimed person work',
      this.logger,
      () =>
        this.db
          .select({ mediaType: events.mediaType, titleTmdbId: events.titleTmdbId })
          .from(events)
          .where(
            and(
              eq(events.kind, PERSON_WORK_KIND.ANNOUNCED),
              isNull(events.notifiedAt),
              gte(events.occurredAt, since),
            ),
          )
          .groupBy(events.mediaType, events.titleTmdbId)
          .orderBy(asc(min(events.occurredAt)), asc(events.mediaType), asc(events.titleTmdbId))
          .limit(limit),
      { since, limit },
    );
  }
}
