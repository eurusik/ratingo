import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, gte, isNull, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { firstOrUndefined } from '@/common/utils/array.utils';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { PERSON_WORK_KIND } from '@/modules/user-actions/domain/constants/person-work-notification.constants';
import {
  NOTIFICATION_TRIGGER,
  type NotificationPayload,
  type PersonWorkTitle,
} from '@/modules/user-actions/domain/entities/user-notification.entity';
import {
  type PersonWorkClaim,
  type PersonWorkDelivery,
} from '@/modules/user-actions/domain/repositories/person-work-notification.repository.interface';

import {
  announcedEventOfTitle,
  followerOfEvent,
  followWantsEventGroups,
  servedPersonOfEvent,
} from './person-work-follow.conditions';

const events = schema.personWorkEvents;
const follows = schema.userPersonFollows;

type PersonWorkDeliveryRow = PersonWorkDelivery & Record<string, unknown>;

const PERSON_WORK_PAYLOAD: NotificationPayload = { workKind: PERSON_WORK_KIND.ANNOUNCED };

@Injectable()
export class NotifyPersonWorkFollowersQuery {
  private readonly logger = new Logger(NotifyPersonWorkFollowersQuery.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async execute(
    title: PersonWorkTitle,
    mediaItemId: string,
    { claimedAt, notifySince }: PersonWorkClaim,
  ): Promise<PersonWorkDelivery> {
    return withDbError(
      'notify followers of person work',
      this.logger,
      async () => {
        const counts = firstOrUndefined(
          await this.db.execute<PersonWorkDeliveryRow>(sql`
            with claimed as (
              update ${events}
              set notified_at = ${claimedAt.toISOString()}::timestamp
              where ${and(announcedEventOfTitle(title.mediaType, title.titleTmdbId), isNull(events.notifiedAt))}
              returning id
            ),
            inserted as (
              insert into ${schema.userNotifications} (user_id, media_item_id, subscription_id, trigger, payload)
              select distinct
                ${follows.userId},
                ${mediaItemId}::uuid,
                null::uuid,
                ${NOTIFICATION_TRIGGER.PERSON_NEW_WORK}::subscription_trigger,
                ${JSON.stringify(PERSON_WORK_PAYLOAD)}::jsonb
              from claimed
              inner join ${events} on ${events.id} = claimed.id
              inner join ${schema.people} on ${servedPersonOfEvent()}
              inner join ${follows} on ${followerOfEvent()}
              where ${and(followWantsEventGroups(), gte(events.occurredAt, notifySince))}
              on conflict do nothing
              returning 1
            )
            select
              (select count(*) from claimed)::int as "claimedEvents",
              (select count(*) from inserted)::int as "notifications"
          `),
        );
        return counts ?? { claimedEvents: 0, notifications: 0 };
      },
      { ...title, mediaItemId },
    );
  }
}
