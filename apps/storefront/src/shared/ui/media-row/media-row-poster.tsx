'use client';

import { useCallback, useState } from 'react';
import { cn } from '@ratingo/web-core/lib';
import { tmdbPosterSrcSet, type TmdbPosterWidth } from '@/shared/config';
import { useTrueAfterHydration } from '@/shared/lib';
import { ReturningImage } from '../returning-image/returning-image';
import { MEDIA_ROW_POSTER } from './media-row-layout';

export const SHEET_POSTER = 'h-15 w-10 rounded-lg';

const shownPosters = new Set<string>();

const ROW_POSTER_WIDTHS: readonly TmdbPosterWidth[] = ['w92', 'w154', 'w185'];

const ROW_POSTER_SIZES = '76px';

function PosterImage({ src, isEager }: { src: string; isEager: boolean }) {
  const wasShownBefore = useTrueAfterHydration(() => shownPosters.has(src));
  const [hasLoaded, setHasLoaded] = useState(false);
  const isShown = wasShownBefore || hasLoaded;
  const markShown = useCallback(() => {
    shownPosters.add(src);
    setHasLoaded(true);
  }, [src]);
  const catchLoadBeforeHydration = useCallback(
    (root: HTMLSpanElement | null) => {
      const image = root?.querySelector('img');
      if (image?.complete && image.naturalWidth > 0) markShown();
    },
    [markShown],
  );

  return (
    <span ref={catchLoadBeforeHydration} className="contents">
      <ReturningImage
        unoptimized
        src={src}
        srcSet={tmdbPosterSrcSet(src, ROW_POSTER_WIDTHS)}
        sizes={ROW_POSTER_SIZES}
        alt=""
        width={128}
        height={192}
        loading={isEager ? 'eager' : 'lazy'}
        onLoad={markShown}
        className={cn(
          'size-full object-cover transition-opacity duration-200 motion-reduce:transition-none',
          isShown ? 'opacity-100' : 'opacity-0',
        )}
      />
    </span>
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
