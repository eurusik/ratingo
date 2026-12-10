import { generatePersonSlug } from '@/common/utils/slug.util';
import type {
  CreditsData,
  CastMember,
  CrewMember,
} from '@/modules/catalog/domain/types/common.types';
import type {
  Credits,
  CastMember as TmdbCastMember,
  CrewMember as TmdbCrewMember,
} from '@/modules/shared/contracts';

import { type StoredPeople } from '../queries/shared/credited-people.query';

export class CreditsMapper {
  static toDto(credits: Partial<Credits> | null, people: StoredPeople): CreditsData | null {
    if (!credits) return null;

    return {
      cast: (credits.cast ?? []).map((member) => this.mapCastMember(member, people)),
      crew: (credits.crew ?? []).map((member) => this.mapCrewMember(member, people)),
    };
  }

  private static mapCastMember(member: TmdbCastMember, people: StoredPeople): CastMember {
    const stored = people.get(member.tmdbId);
    const name = stored?.name ?? member.name;
    return {
      tmdbId: member.tmdbId,
      personId: `tmdb:${member.tmdbId}`,
      slug: CreditsMapper.generateSlug(name),
      name,
      character: member.character,
      profilePath: stored?.profilePath ?? member.profilePath,
      order: member.order,
      isStub: stored?.isStub ?? true,
    };
  }

  private static mapCrewMember(member: TmdbCrewMember, people: StoredPeople): CrewMember {
    const stored = people.get(member.tmdbId);
    const name = stored?.name ?? member.name;
    return {
      tmdbId: member.tmdbId,
      personId: `tmdb:${member.tmdbId}`,
      slug: CreditsMapper.generateSlug(name),
      name,
      job: member.job,
      department: member.department,
      profilePath: stored?.profilePath ?? member.profilePath,
      isStub: stored?.isStub ?? true,
    };
  }

  private static generateSlug(name: string): string | null {
    if (!name.trim()) return null;

    return generatePersonSlug(name);
  }
}
