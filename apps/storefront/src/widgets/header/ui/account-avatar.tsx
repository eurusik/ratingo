import type { MeDto } from '@ratingo/web-core/auth';
import { RoleMark, teamRoleOf } from '@/entities/team-role';
import { UserAvatar } from './user-avatar';

interface AccountAvatarProps {
  user: MeDto;
  size: 'sm' | 'md';
  className?: string;
}

export function AccountAvatar({ user, size, className }: AccountAvatarProps) {
  const role = teamRoleOf(user);
  return (
    <span className="relative flex">
      <UserAvatar user={user} size={size} className={className} />
      {role ? <RoleMark role={role} size={size} /> : null}
    </span>
  );
}
