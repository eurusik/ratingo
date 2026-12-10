import { type KnownPerson } from '@/modules/people/domain/entities/known-people';

import { type KnownPeopleResponseDto, type KnownPersonDto } from '../dto/known-people.dto';

function toKnownPersonDto(person: KnownPerson): KnownPersonDto {
  return {
    tmdbId: person.personTmdbId,
    inCast: person.inCast,
    inCrew: person.inCrew,
    titles: person.titles.map(({ type, slug, title, posterPath }) => ({
      type,
      slug,
      title,
      posterPath,
    })),
  };
}

export function toKnownPeopleResponseDto(people: KnownPerson[]): KnownPeopleResponseDto {
  return { people: people.map(toKnownPersonDto) };
}
