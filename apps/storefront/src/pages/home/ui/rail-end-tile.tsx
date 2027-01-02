'use client';

import type { LucideIcon } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { ForwardLink } from '@/shared/ui';

type RailEndTileSize = 'poster' | 'card';

const SIZE_CLASS: Record<RailEndTileSize, string> = {
  poster: 'h-36 w-24 md:aspect-2/3 md:h-auto md:w-full md:text-sm',
  card: 'h-31 w-28 md:h-33 md:w-30',
};

interface RailEndTileProps {
  href: string;
  label: string;
  icon: LucideIcon;
  size?: RailEndTileSize;
  ariaLabel?: string;
  onOpen: () => void;
}

export function RailEndTile({
  href,
  label,
  icon: Icon,
  size = 'poster',
  ariaLabel,
  onOpen,
}: RailEndTileProps) {
  return (
    <ForwardLink
      href={href}
      onClick={onOpen}
      aria-label={ariaLabel}
      className={cn(
        'flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-separator px-2 text-center text-[13px] leading-tight font-semibold break-words text-muted no-underline transition-colors outline-none hover:border-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-focus motion-reduce:transition-none',
        SIZE_CLASS[size],
      )}
    >
      <Icon aria-hidden className="size-6" />
      {label}
    </ForwardLink>
  );
}
