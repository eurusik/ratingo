import { ImageAvatar } from '@/shared/ui';

const SIZES = {
  md: { pixels: 36, className: 'size-9' },
  sm: { pixels: 28, className: 'size-7 text-xs' },
} as const;

interface ReviewAvatarProps {
  username: string;
  avatarUrl?: string | null;
  size?: keyof typeof SIZES;
}

export function ReviewAvatar({ username, avatarUrl, size = 'md' }: ReviewAvatarProps) {
  const { pixels, className } = SIZES[size];
  return (
    <ImageAvatar
      size="sm"
      aria-hidden
      name={username}
      src={avatarUrl}
      pixels={pixels}
      className={`shrink-0 ${className}`}
    />
  );
}
