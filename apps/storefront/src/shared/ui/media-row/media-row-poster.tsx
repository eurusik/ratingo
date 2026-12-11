'use client';

import { useState } from 'react';
import Image from 'next/image';
import { cn } from '@ratingo/web-core/lib';
import { MEDIA_ROW_POSTER } from './media-row-layout';

export const SHEET_POSTER = 'h-15 w-10 rounded-lg';

const shownPosters = new Set<string>();

function PosterImage({ src, isEager }: { src: string; isEager: boolean }) {
  const [isShown, setIsShown] = useState(() => shownPosters.has(src));

  return (
    <Image
      unoptimized
      src={src}
      alt=""
      width={128}
      height={192}
      loading={isEager ? 'eager' : 'lazy'}
      onLoad={() => {
        shownPosters.add(src);
        setIsShown(true);
      }}
      className={cn(
        'size-full object-cover transition-opacity duration-200 motion-reduce:transition-none',
        isShown ? 'opacity-100' : 'opacity-0',
      )}
    />
  );
}

interface MediaRowPosterProps {
  imageUrl?: string;
  isEager?: boolean;
  className?: string;
  artMarker?: Record<string, string>;
}

export function MediaRowPoster({
  imageUrl,
  isEager = false,
  className = MEDIA_ROW_POSTER,
  artMarker,
}: MediaRowPosterProps) {
  return (
    <span
      {...artMarker}
      aria-hidden
      className={cn('poster-outline shrink-0 overflow-hidden bg-default', className)}
    >
      {imageUrl ? <PosterImage key={imageUrl} src={imageUrl} isEager={isEager} /> : null}
    </span>
  );
}
