import { type EventFeedCandidate } from '../entities/person-event-feed';

export interface IPersonEventFeedRepository {
  findCandidates(userId: string, since: Date | null): Promise<EventFeedCandidate[]>;
}

export const PERSON_EVENT_FEED_REPOSITORY = Symbol('PERSON_EVENT_FEED_REPOSITORY');
