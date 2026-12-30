'use client';

import { useCallback, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import type { ImageKind, ImageUrls } from '@/shared/api';
import { tmdbSrcSet, type TmdbImageWidth } from '@/shared/config';
import { ReturningImage } from '@/shared/ui';

const WIDTHS: Record<ImageKind, readonly TmdbImageWidth[]> = {
  poster: ['w154', 'w342', 'w500'],
  backdrop: ['w300', 'w780'],
};

const RATIO: Record<ImageKind, string> = { poster: 'aspect-2/3', backdrop: 'aspect-video' };

interface PictureFrameProps {
  kind: ImageKind;
  image: ImageUrls;
  sizes: string;
  className?: string;
  brokenText?: string;
  onBroken?: () => void;
}

export function PictureFrame({
  kind,
  image,
  sizes,
  className,
  brokenText,
  onBroken,
}: PictureFrameProps) {
  const [state, setState] = useState<'loading' | 'shown' | 'broken'>('loading');
  const showIfReady = useCallback((frame: HTMLSpanElement | null) => {
    const picture = frame?.querySelector('img');
    if (picture?.complete && picture.naturalWidth > 0) setState('shown');
  }, []);

  return (
    <span
      ref={showIfReady}
      className={cn(
        'poster-outline block shrink-0 overflow-hidden bg-default',
        RATIO[kind],
        className,
      )}
    >
      {state === 'broken' ? (
        <span className="flex size-full flex-col items-center justify-center gap-2 p-2 text-center text-[13px] text-muted">
          <ImageOff aria-hidden className="size-5" />
          {brokenText}
        </span>
      ) : (
        <ReturningImage
          fill
          unoptimized
          src={image.medium}
          srcSet={tmdbSrcSet(image.medium, WIDTHS[kind])}
          sizes={sizes}
          alt=""
          loading="lazy"
          onLoad={() => setState('shown')}
          onError={() => {
            setState('broken');
            onBroken?.();
          }}
          className={cn(
            'object-cover transition-opacity duration-200 motion-reduce:transition-none',
            state === 'loading' && 'opacity-0',
          )}
        />
      )}
    </span>
  );
}
