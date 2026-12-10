import {
  NOTIFICATION_PERSON_GROUP_ORDER,
  type NotificationPersonGroup,
} from '../constants/person-work-notification.constants';

export function notificationPersonGroups(
  eventGroups: readonly string[] | null,
  notifyGroups: readonly string[] | null,
): NotificationPersonGroup[] {
  return NOTIFICATION_PERSON_GROUP_ORDER.filter(
    (group) =>
      (eventGroups ?? []).includes(group) &&
      (notifyGroups === null || notifyGroups.includes(group)),
  );
}
