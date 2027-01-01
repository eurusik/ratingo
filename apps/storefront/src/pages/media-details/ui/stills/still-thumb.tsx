'use client';

import { cn } from '@ratingo/web-core/lib';
import { tmdbImageUrl, tmdbSrcSet, type TmdbBackdropWidth } from '@/shared/config';
import { interpolate, useTranslation } from '@/shared/i18n';
import { ReturningImage } from '@/shared/ui';
import type { TitleStill } from '@/pages/media-details/model/stills/stills';
import { stillFrameMarker } from './still-frames';

export const STILL_SIZES = {
  rail: '(min-width: 48rem) 336px, 280px',
  only: '(min-width: 48rem) 336px, 100vw',
  grid: '(min-width: 48rem) 208px, 50vw',
} as const;

const PREVIEW_WIDTHS: readonly TmdbBackdropWidth[] = ['w300', 'w780'];

export function previewSourceOf(path: string) {
  const src = tmdbImageUrl(path, 'w780');
  return { src, srcSet: tmdbSrcSet(src, PREVIEW_WIDTHS) };
}

interface StillThumbProps {
  still: TitleStill;
  number: number;
  sizes: string;
  onOpen: (path: string) => void;
  className?: string;
}

export function StillThumb({ still, number, sizes, onOpen, className }: StillThumbProps) {
  const { dict } = useTranslation();

  return (
    <button
      type="button"
      onClick={() => onOpen(still.path)}
      aria-label={interpolate(dict.details.stills.open, { number })}
      className={cn(
        'block rounded-[14px] transition-opacity hover:opacity-85 active:opacity-70 md:rounded-2xl',
        className,
      )}
    >
      <span
        {...stillFrameMarker(still.path)}
        className="poster-outline relative block aspect-video w-full overflow-hidden rounded-[inherit] bg-surface-secondary"
      >
        <ReturningImage
          {...previewSourceOf(still.path)}
          alt=""
          fill
          unoptimized
          sizes={sizes}
          className="object-cover"
        />
      </span>
    </button>
  );
}
