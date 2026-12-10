import { Injectable } from '@nestjs/common';

import {
  type NotificationPeople,
  type PersonWorkTitle,
} from '@/modules/user-actions/domain/entities/user-notification.entity';
import {
  type IPersonWorkNotificationRepository,
  type PersonWorkClaim,
  type PersonWorkDelivery,
} from '@/modules/user-actions/domain/repositories/person-work-notification.repository.interface';
import { FollowedPeopleInTitlesQuery } from '@/modules/user-actions/infrastructure/queries/followed-people-in-titles.query';
import { NotifyPersonWorkFollowersQuery } from '@/modules/user-actions/infrastructure/queries/notify-person-work-followers.query';
import { TitlesWithUnclaimedPersonWorkQuery } from '@/modules/user-actions/infrastructure/queries/titles-with-unclaimed-person-work.query';

@Injectable()
export class DrizzlePersonWorkNotificationRepository implements IPersonWorkNotificationRepository {
  constructor(
    private readonly notifyFollowersQuery: NotifyPersonWorkFollowersQuery,
    private readonly followedPeopleQuery: FollowedPeopleInTitlesQuery,
    private readonly unclaimedTitlesQuery: TitlesWithUnclaimedPersonWorkQuery,
  ) {}

  notifyFollowersOfUnclaimedEvents(
    title: PersonWorkTitle,
    mediaItemId: string,
    claim: PersonWorkClaim,
  ): Promise<PersonWorkDelivery> {
    return this.notifyFollowersQuery.execute(title, mediaItemId, claim);
  }

  findNotifiableTitlesWithUnclaimedEvents(since: Date, limit: number): Promise<PersonWorkTitle[]> {
    return this.unclaimedTitlesQuery.execute(since, limit);
  }

  findFollowedPeople(
    userId: string,
    mediaItemIds: string[],
    limit: number,
  ): Promise<Map<string, NotificationPeople>> {
    return this.followedPeopleQuery.execute(userId, mediaItemIds, limit);
  }
}
