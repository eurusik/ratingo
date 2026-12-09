import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, eq, inArray, lt, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { PERSON_WORK_KIND } from '@/modules/user-actions/domain/constants/person-work-notification.constants';
import {
  NOTIFICATION_TRIGGER,
  type NotificationPayload,
} from '@/modules/user-actions/domain/entities/user-notification.entity';

import { followWantsEventGroups, servedPersonOfEvent } from './person-work-follow.conditions';

const PERSON_WORK_PAYLOAD: NotificationPayload = { workKind: PERSON_WORK_KIND.ANNOUNCED };

const events = schema.personWorkEvents;
const follows = schema.userPersonFollows;

@Injectable()
export class NotifyPersonWorkFollowersQuery {
  private readonly logger = new Logger(NotifyPersonWorkFollowersQuery.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async execute(mediaItemId: string, eventIds: string[]): Promise<number> {
    if (eventIds.length === 0) return 0;
    return withDbError(
      'notify followers of person work',
      this.logger,
      async () => {
        const inserted = await this.db.execute<{ id: string }>(sql`
          insert into ${schema.userNotifications} (user_id, media_item_id, subscription_id, trigger, payload)
          select distinct
            ${follows.userId},
            ${mediaItemId}::uuid,
            null::uuid,
            ${NOTIFICATION_TRIGGER.PERSON_NEW_WORK}::subscription_trigger,
            ${JSON.stringify(PERSON_WORK_PAYLOAD)}::jsonb
          from ${events}
          inner join ${schema.people} on ${servedPersonOfEvent()}
          inner join ${follows} on ${eq(follows.personId, events.personId)}
          where ${and(
            inArray(events.id, eventIds),
            lt(follows.createdAt, events.occurredAt),
            followWantsEventGroups(),
          )}
          on conflict do nothing
          returning id
        `);
        return inserted.length;
      },
      { mediaItemId, events: eventIds.length },
    );
  }
}
