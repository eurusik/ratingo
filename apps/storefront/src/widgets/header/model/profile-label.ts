import type { MeDto } from '@ratingo/web-core/auth';
import { teamRoleOf } from '@/entities/team-role';
import { interpolate, useTranslation } from '@/shared/i18n';

export function useProfileLabel(user: MeDto): string {
  const { dict } = useTranslation();
  const role = teamRoleOf(user);
  return role
    ? interpolate(dict.header.profileWithRole, { role: dict.profile.roles[role] })
    : dict.header.profile;
}
