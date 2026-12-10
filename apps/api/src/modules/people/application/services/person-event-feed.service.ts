import { Inject, Injectable } from '@nestjs/common';

import {
  type EventFeed,
  type EventFeedQuery,
} from '@/modules/people/domain/entities/person-event-feed';
import { buildEventFeed } from '@/modules/people/domain/policies/person-event-feed.policy';
import {
  type IPersonEventFeedRepository,
  PERSON_EVENT_FEED_REPOSITORY,
} from '@/modules/people/domain/repositories/person-event-feed.repository.interface';

@Injectable()
export class PersonEventFeedService {
  constructor(
    @Inject(PERSON_EVENT_FEED_REPOSITORY)
    private readonly feed: IPersonEventFeedRepository,
  ) {}

  async getFeed(userId: string, query: EventFeedQuery): Promise<EventFeed> {
    const candidates = await this.feed.findCandidates(userId, query.since);
    return buildEventFeed(candidates, query);
  }
}
