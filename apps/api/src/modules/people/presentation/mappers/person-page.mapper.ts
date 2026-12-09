import { ImageMapper } from '@/common/mappers/image.mapper';
import { generateSlug } from '@/common/utils/slug.util';
import {
  type PersonCreditsRequest,
  type PersonCreditsResult,
  type PersonPage,
} from '@/modules/people/application/services/person-page.service';
import { type Person } from '@/modules/people/domain/entities/person';
import { type PersonCreditView } from '@/modules/people/domain/types/person-read.types';

import { type PersonCreditsQueryDto } from '../dto/person-credits-query.dto';
import {
  type PersonCreditDto,
  type PersonCreditsResponseDto,
  type PersonPageResponseDto,
  type PersonProfileDto,
} from '../dto/person-response.dto';

export function toPersonCreditDto({
  credit,
  media,
  status,
  isUpcoming,
}: PersonCreditView): PersonCreditDto {
  return {
    mediaType: credit.mediaType,
    tmdbId: credit.titleTmdbId,
    title: credit.title,
    originalTitle: credit.originalTitle,
    poster: ImageMapper.toPoster(credit.posterPath),
    releaseDate: credit.releaseDate,
    creditGroups: credit.creditGroups,
    jobs: credit.jobs,
    character: credit.character,
    episodeCount: credit.episodeCount,
    voteCount: credit.voteCount,
    voteAverage: credit.voteAverage,
    isUpcoming,
    status,
    media,
  };
}

export function toPersonProfileDto(person: Person): PersonProfileDto {
  return {
    tmdbId: person.tmdbId,
    slug: generateSlug(person.name, person.tmdbId),
    name: person.name,
    profile: ImageMapper.toProfile(person.profilePath),
    biography: person.biography,
    biographyLanguage: person.biography === null ? null : person.biographyLanguage,
    birthday: person.birthday,
    deathday: person.deathday,
    placeOfBirth: person.placeOfBirth,
    knownForDepartment: person.knownForDepartment,
  };
}

export function toPersonPageResponseDto(page: PersonPage): PersonPageResponseDto {
  return {
    ...toPersonProfileDto(page.person),
    comingUp: page.comingUp.map(toPersonCreditDto),
    knownFor: page.knownFor.map(toPersonCreditDto),
    groups: page.groups,
    defaultGroup: page.defaultGroup,
    credits: page.credits.items.map(toPersonCreditDto),
    hasMore: page.credits.hasMore,
  };
}

export function toPersonCreditsResponseDto(result: PersonCreditsResult): PersonCreditsResponseDto {
  return {
    group: result.group,
    items: result.items.map(toPersonCreditDto),
    hasMore: result.hasMore,
  };
}

export function toPersonCreditsRequest(query: PersonCreditsQueryDto): PersonCreditsRequest {
  return {
    group: query.group,
    type: query.type,
    decade: query.decade,
    upcoming: query.upcoming,
    sort: query.sort,
    limit: query.limit,
    offset: query.offset,
  };
}
