import { sql, type SQL } from 'drizzle-orm';

import {
  NOTIFICATION_TRIGGER,
  type NotificationTrigger,
} from '@/modules/user-actions/domain/entities/user-notification.entity';

export const DISCUSSION_TRIGGERS: ReadonlySet<NotificationTrigger> = new Set([
  NOTIFICATION_TRIGGER.REVIEW_REPLY,
  NOTIFICATION_TRIGGER.REVIEW_REACTION,
]);

function literal(trigger: NotificationTrigger): SQL {
  return sql.raw(`'${trigger}'`);
}

export const REPLY_TRIGGER_SQL = literal(NOTIFICATION_TRIGGER.REVIEW_REPLY);

export const REACTION_TRIGGER_SQL = literal(NOTIFICATION_TRIGGER.REVIEW_REACTION);

export const DISCUSSION_TRIGGERS_SQL = sql.join([...DISCUSSION_TRIGGERS].map(literal), sql`, `);
