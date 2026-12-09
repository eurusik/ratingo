import { type MediaType } from '@/common/enums/media-type.enum';

import { type NotificationPeople } from '../entities/user-notification.entity';

export const PERSON_WORK_NOTIFICATION_REPOSITORY = Symbol('PERSON_WORK_NOTIFICATION_REPOSITORY');

export interface PersonWorkTitle {
  mediaType: MediaType;
  titleTmdbId: number;
}

export interface IPersonWorkNotificationRepository {
  findNotifiableMediaItemId(title: PersonWorkTitle): Promise<string | null>;
  claimEvents(title: PersonWorkTitle, claimedAt: Date): Promise<string[]>;
  releaseClaims(eventIds: string[]): Promise<void>;
  notifyFollowers(mediaItemId: string, eventIds: string[]): Promise<number>;
  findFollowedPeople(
    userId: string,
    mediaItemIds: string[],
    limit: number,
  ): Promise<Map<string, NotificationPeople>>;
}
