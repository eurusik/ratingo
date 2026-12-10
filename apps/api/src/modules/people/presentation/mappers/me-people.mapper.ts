import { DEFAULT_PAGE_SIZE } from '@/common/constants';
import { type OffsetPaginationMeta, type OffsetPaginationQueryDto } from '@/common/dtos';
import { ImageMapper } from '@/common/mappers/image.mapper';
import { generatePersonSlug } from '@/common/utils/slug.util';
import {
  type FollowedPerson,
  type Page,
  type PageRequest,
} from '@/modules/people/domain/entities/followed-person';
import { type PersonFollowSettings } from '@/modules/people/domain/entities/person-follow';
import { type PersonProgress } from '@/modules/people/domain/entities/person-library';
import { type UpcomingTitle } from '@/modules/people/domain/entities/person-upcoming';

import {
  type FollowedPersonDto,
  type PersonFollowDto,
  type PersonProgressResponseDto,
  type UpcomingTitleDto,
  type UpcomingTitleSummaryDto,
} from '../dto/me-people.dto';

import { toOffsetPaginationMeta } from './pagination-meta.mapper';

export function toPersonFollowDto(settings: PersonFollowSettings): PersonFollowDto {
  return {
    tmdbId: settings.tmdbId,
    followedAt: settings.followedAt.toISOString(),
    notifyGroups: settings.notifyGroups,
  };
}

export function toPageRequest(query: OffsetPaginationQueryDto): PageRequest {
  return { limit: query.limit ?? DEFAULT_PAGE_SIZE, offset: query.offset ?? 0 };
}

export function toPaginationMeta(page: PageRequest, result: Page<unknown>): OffsetPaginationMeta {
  return toOffsetPaginationMeta(page, {
    count: result.items.length,
    total: result.total,
    hasMore: page.offset + result.items.length < result.total,
  });
}

function toUpcomingSummary(title: UpcomingTitle): UpcomingTitleSummaryDto {
  return {
    mediaType: title.mediaType,
    tmdbId: title.titleTmdbId,
    title: title.title,
    poster: ImageMapper.toPoster(title.posterPath),
    releaseDate: title.releaseDate,
    slug: title.catalogMedia?.slug ?? null,
  };
}

export function toUpcomingTitleDto(title: UpcomingTitle): UpcomingTitleDto {
  return {
    ...toUpcomingSummary(title),
    media: title.catalogMedia,
    people: title.people.map((person) => ({
      tmdbId: person.tmdbId,
      name: person.name,
      slug: generatePersonSlug(person.name),
      profile: ImageMapper.toProfile(person.profilePath),
      creditGroups: person.creditGroups,
      character: person.character,
    })),
  };
}

export function toFollowedPersonDto(person: FollowedPerson): FollowedPersonDto {
  return {
    tmdbId: person.tmdbId,
    name: person.name,
    slug: generatePersonSlug(person.name),
    profile: ImageMapper.toProfile(person.profilePath),
    followedAt: person.followedAt,
    notifyGroups: person.notifyGroups,
    nextUpcoming: person.nextUpcoming === null ? null : toUpcomingSummary(person.nextUpcoming),
    progress: person.progress,
    mainGroup: person.mainGroup,
    mainGroupProgress: person.mainGroupProgress,
  };
}

export function toProgressDto(progress: PersonProgress): PersonProgressResponseDto {
  const { nextToWatch } = progress;
  return {
    groups: progress.groups,
    nextToWatch:
      nextToWatch === null
        ? null
        : {
            mediaType: nextToWatch.mediaType,
            tmdbId: nextToWatch.titleTmdbId,
            mediaItemId: nextToWatch.mediaItemId,
            title: nextToWatch.title,
            slug: nextToWatch.slug,
            poster: ImageMapper.toPoster(nextToWatch.posterPath),
            releaseDate: nextToWatch.releaseDate,
          },
  };
}
