import { type MediaType } from '@/common/enums/media-type.enum';

import { type NotificationPeople } from '../entities/user-notification.entity';

export const PERSON_WORK_NOTIFICATION_REPOSITORY = Symbol('PERSON_WORK_NOTIFICATION_REPOSITORY');

export interface PersonWorkTitle {
  mediaType: MediaType;
  titleTmdbId: number;
}

export interface PersonWorkDelivery {
  claimedEvents: number;
  notifications: number;
}

export interface IPersonWorkNotificationRepository {
  findNotifiableMediaItemId(title: PersonWorkTitle): Promise<string | null>;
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
