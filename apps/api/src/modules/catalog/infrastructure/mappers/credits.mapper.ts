import { generatePersonSlug } from '@/common/utils/slug.util';
import type {
  CreditsData,
  CastMember,
  CrewMember,
} from '@/modules/catalog/domain/types/common.types';
import {
  resolveCreditedPerson,
  type StoredPeople,
} from '@/modules/catalog/domain/utils/credited-person.utils';
import type {
  Credits,
  CastMember as TmdbCastMember,
  CrewMember as TmdbCrewMember,
} from '@/modules/shared/contracts';

export class CreditsMapper {
  static toDto(credits: Partial<Credits> | null, people: StoredPeople): CreditsData | null {
    if (!credits) return null;

    return {
      cast: (credits.cast ?? []).map((member) => this.mapCastMember(member, people)),
      crew: (credits.crew ?? []).map((member) => this.mapCrewMember(member, people)),
    };
  }

  private static mapCastMember(member: TmdbCastMember, people: StoredPeople): CastMember {
    const { name, profilePath, isStub } = resolveCreditedPerson(member, people.get(member.tmdbId));
    return {
      tmdbId: member.tmdbId,
      personId: `tmdb:${member.tmdbId}`,
      slug: CreditsMapper.generateSlug(name),
      name,
      character: member.character,
      profilePath,
      order: member.order,
      isStub,
    };
  }

  private static mapCrewMember(member: TmdbCrewMember, people: StoredPeople): CrewMember {
    const { name, profilePath, isStub } = resolveCreditedPerson(member, people.get(member.tmdbId));
    return {
      tmdbId: member.tmdbId,
      personId: `tmdb:${member.tmdbId}`,
      slug: CreditsMapper.generateSlug(name),
      name,
      job: member.job,
      department: member.department,
      profilePath,
      isStub,
    };
  }

  private static generateSlug(name: string): string | null {
    if (!name.trim()) return null;

    return generatePersonSlug(name);
  }
}
