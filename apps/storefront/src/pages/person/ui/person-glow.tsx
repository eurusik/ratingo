'use client';

import { DETAILS_HERO_BLEED, DownscaledBlur, Reveal, ReturningImage } from '@/shared/ui';
import { useKeptMotion } from '../model/use-kept-motion';
import { usePauseOffScreen } from '../model/use-pause-off-screen';
import { PERSON_GLOW_FADE, PERSON_GLOW_FRAME } from './person-hero-layout';

export function PersonGlow({ imageUrl }: { imageUrl?: string }) {
  const { frameRef, movingRef } = usePauseOffScreen<HTMLDivElement, HTMLSpanElement>(
    Boolean(imageUrl),
  );
  useKeptMotion(movingRef);

  if (!imageUrl) return null;

  return (
    <div ref={frameRef} aria-hidden className={`${DETAILS_HERO_BLEED} ${PERSON_GLOW_FRAME}`}>
      <Reveal className="absolute inset-0">
        <span
          ref={movingRef}
          className="absolute -inset-[15%] animate-glow-drift will-change-[transform,opacity] motion-reduce:animate-none motion-reduce:will-change-auto data-paused:[animation-play-state:paused] data-paused:will-change-auto"
        >
          <DownscaledBlur>
            <ReturningImage
              src={imageUrl}
              alt=""
              fill
              unoptimized
              loading="eager"
              fetchPriority="low"
              className="scale-125 object-cover"
            />
          </DownscaledBlur>
        </span>
        <span className="glow-veil absolute inset-0" />
        <span className="hero-fade absolute inset-0" />
        <span className="md:hero-fade-side absolute inset-0" />
        <span className={PERSON_GLOW_FADE} />
      </Reveal>
    </div>
  );
}
