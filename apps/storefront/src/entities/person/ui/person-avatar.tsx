'use client';

import { ImageAvatar } from '@/shared/ui';

interface PersonAvatarProps {
  name: string;
  photoUrl?: string | null;
  pixels: number;
  className?: string;
}

export function PersonAvatar({ name, photoUrl, pixels, className }: PersonAvatarProps) {
  return (
    <ImageAvatar
      aria-hidden
      name={name}
      src={photoUrl}
      pixels={pixels}
      imageClassName="object-[50%_20%]"
      className={className}
    />
  );
}
