import { cn } from '@ratingo/web-core/lib';
import { ROLE_ICONS } from '../model/role-icons';
import type { TeamRole } from '../model/team-role';

const ROLE_COLOR: Record<TeamRole, string> = {
  admin: 'bg-danger',
  moderator: 'bg-accent-strong',
};

const SIZE = {
  sm: '-right-1.5 size-4.5 ring-2 [&>svg]:size-3',
  md: '-right-1 size-5 ring-[2.5px] [&>svg]:size-3',
} as const;

interface RoleMarkProps {
  role: TeamRole;
  size: keyof typeof SIZE;
}

export function RoleMark({ role, size }: RoleMarkProps) {
  const Icon = ROLE_ICONS[role];
  return (
    <span
      aria-hidden
      className={cn(
        'absolute -bottom-1 flex items-center justify-center rounded-full text-white ring-background',
        ROLE_COLOR[role],
        SIZE[size],
      )}
    >
      <Icon strokeWidth={2.75} />
    </span>
  );
}
