import type { components } from '@ratingo/api-contract';

type NotificationItem = components['schemas']['NotificationItemDto'];

type TitlelessTrigger = 'import_review' | 'moderation';

export type TitleNotification = NotificationItem & {
  trigger: Exclude<NotificationItem['trigger'], TitlelessTrigger>;
  mediaSummary: NonNullable<NotificationItem['mediaSummary']>;
};

export function isTitleNotification(item: NotificationItem): item is TitleNotification {
  return (
    item.mediaSummary !== null &&
    item.trigger !== 'import_review' &&
    item.trigger !== 'moderation'
  );
}
