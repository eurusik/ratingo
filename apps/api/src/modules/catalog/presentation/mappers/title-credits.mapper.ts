import { ImageMapper } from '@/common/mappers/image.mapper';
import { generatePersonSlug } from '@/common/utils/slug.util';
import {
  type CastEntry,
  type CreditedPerson,
  type CrewEntry,
  type CrewPage,
  type MovieCastPage,
  type ShowCastPage,
} from '@/modules/catalog/domain/types/title-credits.types';

import {
  type CastPersonDto,
  type CreditPersonDto,
  type CrewPersonDto,
  type CrewResponseDto,
  type MovieCastResponseDto,
  type ShowCastResponseDto,
} from '../dtos/title-credits.dto';

export function toMovieCastResponseDto(page: MovieCastPage): MovieCastResponseDto {
  return {
    castCount: page.castCount,
    crewCount: page.crewCount,
    main: page.main.map(toCastPersonDto),
    other: page.other.map(toCastPersonDto),
  };
}

export function toShowCastResponseDto(page: ShowCastPage): ShowCastResponseDto {
  return {
    castCount: page.castCount,
    crewCount: page.crewCount,
    mainByBilling: page.mainByBilling,
    main: page.main.map(toCastPersonDto),
    recurring: page.recurring.map(toCastPersonDto),
    guest: page.guest.map(toCastPersonDto),
  };
}

export function toCrewResponseDto(page: CrewPage): CrewResponseDto {
  return {
    castCount: page.castCount,
    crewCount: page.crewCount,
    keyPeople: page.keyPeople.map(toCrewPersonDto),
    producers: page.producers.map(toCrewPersonDto),
    otherDepartments: page.otherDepartments.map(({ department, people }) => ({
      department,
      people: people.map(toCrewPersonDto),
    })),
  };
}

function toCastPersonDto(entry: CastEntry): CastPersonDto {
  return {
    ...toCreditPerson(entry),
    character: entry.character,
    episodeCount: entry.episodeCount,
  };
}

function toCrewPersonDto(entry: CrewEntry): CrewPersonDto {
  return {
    ...toCreditPerson(entry),
    jobs: entry.jobs.map(({ code, episodeCount }) => ({ code, episodeCount })),
  };
}

function toCreditPerson(person: CreditedPerson): CreditPersonDto {
  return {
    tmdbId: person.tmdbId,
    slug: generatePersonSlug(person.name),
    name: person.name,
    originalName: person.originalName,
    profile: ImageMapper.toProfile(person.profilePath),
  };
}
