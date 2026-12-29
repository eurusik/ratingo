import { cn } from '@ratingo/web-core/lib';
import { ROLE_ICONS } from '../model/role-icons';
import type { TeamRole } from '../model/team-role';

const ROLE_COLOR: Record<TeamRole, string> = {
  admin: 'bg-danger',
  moderator: 'bg-accent-strong',
};

const SIZE = {
  sm: '-right-1.5 -bottom-1 size-4.5 ring-2 ring-background [&>svg]:size-3',
  md: '-right-1 -bottom-1 size-5 ring-[2.5px] ring-background [&>svg]:size-3',
  xl: 'right-0 bottom-0 size-9 ring-4 ring-overlay [&>svg]:size-5',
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
        'absolute flex items-center justify-center rounded-full text-white',
        ROLE_COLOR[role],
        SIZE[size],
      )}
    >
      <Icon strokeWidth={2.75} />
    </span>
  );
}
