import { ImageMapper } from '@/common/mappers/image.mapper';
import { generatePersonSlug } from '@/common/utils/slug.util';
import { EVENT_FEED_DEFAULT_LIMIT } from '@/modules/people/domain/constants/work-event.constants';
import {
  type EventFeed,
  type EventFeedItem,
  type EventFeedQuery,
} from '@/modules/people/domain/entities/person-event-feed';

import {
  type PersonEventFeedItemDto,
  type PersonEventFeedQueryDto,
  type PersonEventFeedResponseDto,
} from '../dto/person-event-feed.dto';

import { toOffsetPaginationMeta } from './pagination-meta.mapper';

export function toEventFeedQuery(query: PersonEventFeedQueryDto): EventFeedQuery {
  return {
    since: query.since === undefined ? null : new Date(query.since),
    limit: query.limit ?? EVENT_FEED_DEFAULT_LIMIT,
    offset: query.offset ?? 0,
  };
}

export function toEventFeedResponseDto(
  feed: EventFeed,
  query: EventFeedQuery,
): PersonEventFeedResponseDto {
  return {
    data: feed.items.map(toEventFeedItemDto),
    meta: toOffsetPaginationMeta(query, {
      count: feed.items.length,
      total: feed.total,
      hasMore: feed.hasMore,
    }),
  };
}

function toEventFeedItemDto(item: EventFeedItem): PersonEventFeedItemDto {
  return {
    kind: item.kind,
    occurredAt: item.occurredAt,
    mediaType: item.mediaType,
    titleTmdbId: item.titleTmdbId,
    title: item.title,
    poster: ImageMapper.toPoster(item.posterPath),
    releaseDate: item.releaseDate,
    titleStatus: item.titleStatus,
    media: item.media,
    people: item.people.map((person) => ({
      tmdbId: person.tmdbId,
      name: person.name,
      slug: generatePersonSlug(person.name),
      profile: ImageMapper.toProfile(person.profilePath),
      groups: person.creditGroups,
      jobs: person.jobs,
      character: person.character,
    })),
  };
}
