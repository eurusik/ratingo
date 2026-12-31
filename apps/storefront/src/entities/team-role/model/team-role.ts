import type { MeDto } from '@ratingo/web-core/auth';

type PendingWelcome = NonNullable<MeDto['moderation']['welcome']>;

export type TeamRole = NonNullable<MeDto['moderation']['role']>;

export function teamRoleOf(user: Pick<MeDto, 'role' | 'moderation'> | null): TeamRole | null {
  if (user?.role === 'admin') return 'admin';
  return user?.moderation?.role ?? null;
}

export function pendingWelcomeOf(user: Pick<MeDto, 'moderation'> | null): PendingWelcome | null {
  return user?.moderation?.welcome ?? null;
}

export function hasModerationNews(user: Pick<MeDto, 'moderation'> | null): boolean {
  return user?.moderation?.hasNews === true;
}
