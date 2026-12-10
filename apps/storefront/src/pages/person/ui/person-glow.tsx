'use client';

import { DETAILS_HERO_BLEED, DownscaledBlur, ReturningImage } from '@/shared/ui';
import { usePauseOffScreen } from '../model/use-pause-off-screen';

export function PersonGlow({ imageUrl }: { imageUrl?: string }) {
  const { frameRef, movingRef } = usePauseOffScreen<HTMLDivElement, HTMLSpanElement>();

  if (!imageUrl) return null;

  return (
    <div
      ref={frameRef}
      aria-hidden
      className={`${DETAILS_HERO_BLEED} pointer-events-none -top-(--page-top) bottom-auto -z-10 h-[29.375rem] md:h-[38.75rem]`}
    >
      <span
        ref={movingRef}
        className="absolute -inset-[15%] animate-glow-drift will-change-[transform,opacity] motion-reduce:animate-none data-paused:[animation-play-state:paused]"
      >
        <DownscaledBlur>
          <ReturningImage
            src={imageUrl}
            alt=""
            fill
            unoptimized
            loading="eager"
            className="scale-125 object-cover"
          />
        </DownscaledBlur>
      </span>
      <span className="glow-veil absolute inset-0" />
      <span className="hero-fade absolute inset-0" />
      <span className="md:hero-fade-side absolute inset-0" />
    </div>
  );
}
