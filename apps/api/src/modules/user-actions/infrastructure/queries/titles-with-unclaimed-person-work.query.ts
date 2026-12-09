import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, asc, desc, gte, isNull, max } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { type PersonWorkTitle } from '@/modules/user-actions/domain/entities/user-notification.entity';

import {
  activeCatalogEvaluationOfTitle,
  activeCatalogPolicy,
  readyEligibleTitle,
} from './notifiable-title.conditions';
import {
  announcedEventOfTitle,
  followerOfEvent,
  followWantsEventGroups,
  servedPersonOfEvent,
} from './person-work-follow.conditions';

const events = schema.personWorkEvents;
const titles = schema.mediaItems;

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
          .innerJoin(titles, announcedEventOfTitle(titles.type, titles.tmdbId))
          .innerJoin(schema.catalogPolicies, activeCatalogPolicy())
          .innerJoin(schema.mediaCatalogEvaluations, activeCatalogEvaluationOfTitle())
          .innerJoin(schema.people, servedPersonOfEvent())
          .innerJoin(schema.userPersonFollows, followerOfEvent())
          .where(
            and(
              isNull(events.notifiedAt),
              gte(events.occurredAt, since),
              readyEligibleTitle(),
              followWantsEventGroups(),
            ),
          )
          .groupBy(events.mediaType, events.titleTmdbId)
          .orderBy(desc(max(events.occurredAt)), asc(events.mediaType), asc(events.titleTmdbId))
          .limit(limit),
      { since, limit },
    );
  }
}
