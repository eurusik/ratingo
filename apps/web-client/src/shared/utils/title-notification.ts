import type { components } from '@ratingo/api-contract';

type NotificationItem = components['schemas']['NotificationItemDto'];

export type TitleNotification = NotificationItem & {
  trigger: Exclude<NotificationItem['trigger'], 'import_review'>;
  mediaSummary: NonNullable<NotificationItem['mediaSummary']>;
};

export function isTitleNotification(item: NotificationItem): item is TitleNotification {
  return item.mediaSummary !== null && item.trigger !== 'import_review';
}
