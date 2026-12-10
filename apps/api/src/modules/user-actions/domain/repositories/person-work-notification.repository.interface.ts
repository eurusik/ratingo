import {
  type NotificationPeople,
  type PersonWorkTitle,
} from '../entities/user-notification.entity';

export const PERSON_WORK_NOTIFICATION_REPOSITORY = Symbol('PERSON_WORK_NOTIFICATION_REPOSITORY');

export interface PersonWorkDelivery {
  claimedEvents: number;
  notifications: number;
}

export interface PersonWorkClaim {
  claimedAt: Date;
  notifySince: Date;
}

export interface IPersonWorkNotificationRepository {
  notifyFollowersOfUnclaimedEvents(
    title: PersonWorkTitle,
    mediaItemId: string,
    claim: PersonWorkClaim,
  ): Promise<PersonWorkDelivery>;
  findNotifiableTitlesWithUnclaimedEvents(since: Date, limit: number): Promise<PersonWorkTitle[]>;
  findFollowedPeople(
    userId: string,
    mediaItemIds: string[],
    limit: number,
  ): Promise<Map<string, NotificationPeople>>;
}
