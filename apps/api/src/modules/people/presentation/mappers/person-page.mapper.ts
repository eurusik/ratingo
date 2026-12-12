import { ImageMapper } from '@/common/mappers/image.mapper';
import { generatePersonSlug } from '@/common/utils/slug.util';
import {
  type PersonCreditsRequest,
  type PersonCreditsResult,
  type PersonPage,
} from '@/modules/people/application/services/person-page.service';
import { BIOGRAPHY_SOURCE } from '@/modules/people/domain/constants/biography.constants';
import { type PageRequest } from '@/modules/people/domain/entities/followed-person';
import { isPersonStub, type Person } from '@/modules/people/domain/entities/person';
import { isEpisodicIn } from '@/modules/people/domain/policies/countable-credit.policy';
import { type PersonCreditView } from '@/modules/people/domain/types/person-read.types';

import { type PersonCreditsQueryDto } from '../dto/person-credits-query.dto';
import {
  type PersonCreditDto,
  type PersonCreditsResponseDto,
  type PersonPageResponseDto,
  type PersonProfileDto,
} from '../dto/person-response.dto';

import { toOffsetPaginationMeta } from './pagination-meta.mapper';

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
    episodicGroups: isUpcoming
      ? []
      : credit.creditGroups.filter((group) => isEpisodicIn(credit, group)),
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
    slug: generatePersonSlug(person.name),
    name: person.name,
    profile: ImageMapper.toProfile(person.profilePath),
    ...biographyOf(person),
    birthday: person.birthday,
    deathday: person.deathday,
    placeOfBirth: person.placeOfBirth,
    knownForDepartment: person.knownForDepartment,
    isStub: isPersonStub(person),
  };
}

function biographyOf(
  person: Person,
): Pick<
  PersonProfileDto,
  'biography' | 'biographyLanguage' | 'biographySource' | 'biographySourceUrl'
> {
  if (person.biography === null) {
    return {
      biography: null,
      biographyLanguage: null,
      biographySource: null,
      biographySourceUrl: null,
    };
  }
  return {
    biography: person.biography,
    biographyLanguage: person.biographyLanguage,
    biographySource: person.biographySource,
    biographySourceUrl:
      person.biographySource === BIOGRAPHY_SOURCE.WIKIPEDIA ? person.biographySourceUrl : null,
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

export function toPersonCreditsResponseDto(
  result: PersonCreditsResult,
  page: PageRequest,
): PersonCreditsResponseDto {
  return {
    group: result.group,
    data: result.items.map(toPersonCreditDto),
    meta: toOffsetPaginationMeta(page, { count: result.items.length, hasMore: result.hasMore }),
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
