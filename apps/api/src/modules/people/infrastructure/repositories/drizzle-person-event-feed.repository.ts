import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, desc, eq, gt, isNull, notExists, or, sql, type SQL } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { EligibilityStatus, EvaluationContext } from '@/modules/catalog-policy/public';
import { EVENT_FEED_CANDIDATE_LIMIT } from '@/modules/people/domain/constants/work-event.constants';
import { type EventFeedCandidate } from '@/modules/people/domain/entities/person-event-feed';
import { type IPersonEventFeedRepository } from '@/modules/people/domain/repositories/person-event-feed.repository.interface';

import {
  toEventFeedCandidate,
  type EventFeedCandidateRow,
} from '../mappers/person-event-feed.mapper';
import { readyCatalogTitleOf } from '../queries/work-event.conditions';

const {
  catalogPolicies,
  mediaCatalogEvaluations,
  mediaItems,
  movies,
  people,
  personWorkEvents,
  shows,
  userPersonFollows,
} = schema;

@Injectable()
export class DrizzlePersonEventFeedRepository implements IPersonEventFeedRepository {
  private readonly logger = new Logger(DrizzlePersonEventFeedRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async findCandidates(userId: string, since: Date | null): Promise<EventFeedCandidate[]> {
    const rows: EventFeedCandidateRow[] = await withDbError(
      'find person event feed candidates',
      this.logger,
      () =>
        this.db
          .select({
            personTmdbId: people.tmdbId,
            personName: people.name,
            personProfilePath: people.profilePath,
            personIsAdult: people.isAdult,
            followedAt: userPersonFollows.createdAt,
            notifyGroups: userPersonFollows.notifyGroups,
            kind: personWorkEvents.kind,
            mediaType: personWorkEvents.mediaType,
            titleTmdbId: personWorkEvents.titleTmdbId,
            creditGroups: personWorkEvents.creditGroups,
            jobs: personWorkEvents.jobs,
            character: personWorkEvents.character,
            title: sql<string>`coalesce(${personWorkEvents.title}, ${mediaItems.title}, '')`,
            posterPath: sql<
              string | null
            >`coalesce(${personWorkEvents.posterPath}, ${mediaItems.posterPath})`,
            releaseDate: personWorkEvents.releaseDate,
            titleStatus: sql<
              string | null
            >`coalesce(${movies.status}, ${shows.status}, ${personWorkEvents.titleStatus})`,
            occurredAt: personWorkEvents.occurredAt,
            mediaItemId: mediaItems.id,
            mediaSlug: mediaItems.slug,
          })
          .from(userPersonFollows)
          .innerJoin(people, eq(people.id, userPersonFollows.personId))
          .innerJoin(personWorkEvents, eq(personWorkEvents.personId, userPersonFollows.personId))
          .leftJoin(
            mediaItems,
            readyCatalogTitleOf(personWorkEvents.mediaType, personWorkEvents.titleTmdbId),
          )
          .leftJoin(movies, eq(movies.mediaItemId, mediaItems.id))
          .leftJoin(shows, eq(shows.mediaItemId, mediaItems.id))
          .where(
            and(
              eq(userPersonFollows.userId, userId),
              eq(people.isAdult, false),
              gt(personWorkEvents.occurredAt, userPersonFollows.createdAt),
              since === null ? undefined : gt(personWorkEvents.occurredAt, since),
              or(
                isNull(userPersonFollows.notifyGroups),
                sql`${personWorkEvents.creditGroups} && ${userPersonFollows.notifyGroups}`,
              ),
              this.notIneligible(),
            ),
          )
          .orderBy(desc(personWorkEvents.occurredAt), desc(personWorkEvents.id))
          .limit(EVENT_FEED_CANDIDATE_LIMIT),
      { userId },
    );
    return rows.map(toEventFeedCandidate);
  }

  private notIneligible(): SQL {
    return notExists(
      this.db
        .select({ one: sql`1` })
        .from(mediaCatalogEvaluations)
        .innerJoin(
          catalogPolicies,
          and(
            eq(catalogPolicies.version, mediaCatalogEvaluations.policyVersion),
            eq(catalogPolicies.isActive, true),
          ),
        )
        .where(
          and(
            eq(mediaCatalogEvaluations.mediaItemId, mediaItems.id),
            eq(mediaCatalogEvaluations.context, EvaluationContext.CATALOG),
            eq(mediaCatalogEvaluations.status, EligibilityStatus.INELIGIBLE),
          ),
        ),
    );
  }
}
