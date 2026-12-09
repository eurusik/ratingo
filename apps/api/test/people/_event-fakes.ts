import { type MediaType } from '../../src/common/enums/media-type.enum';
import { type CreditGroup } from '../../src/modules/people/domain/constants/credit-group';
import { WORK_EVENT_KIND } from '../../src/modules/people/domain/constants/work-event-kind';
import { type EventFeedCandidate } from '../../src/modules/people/domain/entities/person-event-feed';
import { type IPersonEventFeedRepository } from '../../src/modules/people/domain/repositories/person-event-feed.repository.interface';

import { type InMemoryPeopleStore, type SeedPerson } from './_follow-fakes';

export interface SeedEvent {
  personTmdbId: number;
  mediaType: MediaType;
  titleTmdbId: number;
  creditGroups: CreditGroup[];
  title: string;
  occurredAt: Date;
  jobs?: string[];
  character?: string | null;
  releaseDate?: string | null;
  titleStatus?: string | null;
  ineligible?: boolean;
}

export class InMemoryPersonEventFeedRepository implements IPersonEventFeedRepository {
  readonly events: SeedEvent[] = [];

  constructor(private readonly store: InMemoryPeopleStore) {}

  async findCandidates(userId: string): Promise<EventFeedCandidate[]> {
    return this.store.follows
      .filter((follow) => follow.userId === userId)
      .flatMap((follow) => {
        const person = this.store.personById(follow.personId) as SeedPerson;
        return this.events
          .filter((event) => event.personTmdbId === person.tmdbId && !event.ineligible)
          .map((event) => {
            const catalogTitle = this.store.catalogOf(event.mediaType, event.titleTmdbId);
            return {
              personTmdbId: person.tmdbId,
              personName: person.name,
              personProfilePath: person.profilePath,
              personIsAdult: person.isAdult ?? false,
              followedAt: follow.createdAt,
              notifyGroups: follow.notifyGroups,
              kind: WORK_EVENT_KIND.ANNOUNCED,
              mediaType: event.mediaType,
              titleTmdbId: event.titleTmdbId,
              creditGroups: event.creditGroups,
              jobs: event.jobs ?? [],
              character: event.character ?? null,
              title: event.title,
              posterPath: null,
              releaseDate: event.releaseDate ?? null,
              titleStatus: event.titleStatus ?? null,
              occurredAt: event.occurredAt,
              media: catalogTitle && { id: catalogTitle.mediaItemId, slug: catalogTitle.slug },
            };
          });
      });
  }
}
