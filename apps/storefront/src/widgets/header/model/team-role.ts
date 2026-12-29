import type { MeDto } from '@ratingo/web-core/auth';

export type TeamRole = NonNullable<MeDto['moderation']['role']>;

export function teamRoleOf(user: Pick<MeDto, 'role' | 'moderation'> | null): TeamRole | null {
  if (user?.role === 'admin') return 'admin';
  return user?.moderation?.role ?? null;
}
