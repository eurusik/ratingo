import { Inject, Injectable, Logger } from '@nestjs/common';

import { sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { firstOrUndefined } from '@/common/utils/array.utils';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { PERSON_WORK_KIND } from '@/modules/user-actions/domain/constants/person-work-notification.constants';
import {
  NOTIFICATION_TRIGGER,
  type NotificationPayload,
} from '@/modules/user-actions/domain/entities/user-notification.entity';
import {
  type PersonWorkDelivery,
  type PersonWorkTitle,
} from '@/modules/user-actions/domain/repositories/person-work-notification.repository.interface';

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
    claimedAt: Date,
  ): Promise<PersonWorkDelivery> {
    return withDbError(
      'notify followers of person work',
      this.logger,
      async () => {
        const counts = firstOrUndefined(
          await this.db.execute<PersonWorkDeliveryRow>(sql`
            with claimed as (
              update ${schema.personWorkEvents}
              set notified_at = ${claimedAt.toISOString()}::timestamp
              where media_type = ${title.mediaType}
                and title_tmdb_id = ${title.titleTmdbId}
                and kind = ${PERSON_WORK_KIND.ANNOUNCED}
                and notified_at is null
              returning person_id, credit_groups, occurred_at
            ),
            inserted as (
              insert into ${schema.userNotifications} (user_id, media_item_id, subscription_id, trigger, payload)
              select distinct
                follows.user_id,
                ${mediaItemId}::uuid,
                null::uuid,
                ${NOTIFICATION_TRIGGER.PERSON_NEW_WORK}::subscription_trigger,
                ${JSON.stringify(PERSON_WORK_PAYLOAD)}::jsonb
              from claimed
              inner join ${schema.people} person
                on person.id = claimed.person_id and person.is_adult = false
              inner join ${schema.userPersonFollows} follows
                on follows.person_id = claimed.person_id
              where follows.created_at < claimed.occurred_at
                and (follows.notify_groups is null or follows.notify_groups && claimed.credit_groups)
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
