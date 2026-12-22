import type { MeDto } from '@ratingo/web-core/auth';
import { ImageAvatar } from '@/shared/ui';

const PIXELS = { sm: 32, md: 40, lg: 48 } as const;

interface UserAvatarProps {
  user: Pick<MeDto, 'username' | 'avatarUrl'>;
  size?: keyof typeof PIXELS;
  className?: string;
}

export function UserAvatar({ user, size = 'sm', className }: UserAvatarProps) {
  return (
    <ImageAvatar
      size={size}
      name={user.username}
      src={user.avatarUrl}
      pixels={PIXELS[size]}
      loading="eager"
      className={className}
    />
  );
}
