import {
  type NotificationPeople,
  type PersonWorkTitle,
} from '../entities/user-notification.entity';

export const PERSON_WORK_NOTIFICATION_REPOSITORY = Symbol('PERSON_WORK_NOTIFICATION_REPOSITORY');

export interface PersonWorkDelivery {
  claimedEvents: number;
  notifications: number;
}

export interface IPersonWorkNotificationRepository {
  notifyFollowersOfUnclaimedEvents(
    title: PersonWorkTitle,
    mediaItemId: string,
    claimedAt: Date,
  ): Promise<PersonWorkDelivery>;
  findFollowedPeople(
    userId: string,
    mediaItemIds: string[],
    limit: number,
  ): Promise<Map<string, NotificationPeople>>;
}
