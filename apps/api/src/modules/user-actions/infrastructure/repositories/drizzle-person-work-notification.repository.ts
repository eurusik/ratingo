import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, eq, inArray, isNull } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import { firstOrUndefined } from '@/common/utils/array.utils';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { EligibilityStatus, EvaluationContext } from '@/modules/catalog-policy/public';
import { type NotificationPeople } from '@/modules/user-actions/domain/entities/user-notification.entity';
import {
  type IPersonWorkNotificationRepository,
  type PersonWorkTitle,
} from '@/modules/user-actions/domain/repositories/person-work-notification.repository.interface';
import { FollowedPeopleInTitlesQuery } from '@/modules/user-actions/infrastructure/queries/followed-people-in-titles.query';
import { NotifyPersonWorkFollowersQuery } from '@/modules/user-actions/infrastructure/queries/notify-person-work-followers.query';
import { announcedEventOfTitle } from '@/modules/user-actions/infrastructure/queries/person-work-follow.conditions';

const events = schema.personWorkEvents;

@Injectable()
export class DrizzlePersonWorkNotificationRepository implements IPersonWorkNotificationRepository {
  private readonly logger = new Logger(DrizzlePersonWorkNotificationRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
    private readonly notifyFollowersQuery: NotifyPersonWorkFollowersQuery,
    private readonly followedPeopleQuery: FollowedPeopleInTitlesQuery,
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

  claimEvents(title: PersonWorkTitle, claimedAt: Date): Promise<string[]> {
    return withDbError(
      'claim person work events',
      this.logger,
      async () => {
        const claimed = await this.db
          .update(events)
          .set({ notifiedAt: claimedAt })
          .where(
            and(
              announcedEventOfTitle(title.mediaType, title.titleTmdbId),
              isNull(events.notifiedAt),
            ),
          )
          .returning({ id: events.id });
        return claimed.map((event) => event.id);
      },
      { ...title },
    );
  }

  async releaseClaims(eventIds: string[]): Promise<void> {
    if (eventIds.length === 0) return;
    return withDbError(
      'release person work event claims',
      this.logger,
      async () => {
        await this.db.update(events).set({ notifiedAt: null }).where(inArray(events.id, eventIds));
      },
      { count: eventIds.length },
    );
  }

  notifyFollowers(mediaItemId: string, eventIds: string[]): Promise<number> {
    return this.notifyFollowersQuery.execute(mediaItemId, eventIds);
  }

  findFollowedPeople(
    userId: string,
    mediaItemIds: string[],
    limit: number,
  ): Promise<Map<string, NotificationPeople>> {
    return this.followedPeopleQuery.execute(userId, mediaItemIds, limit);
  }
}
