'use client';

import { useState, type CSSProperties } from 'react';
import { cn } from '@ratingo/web-core/lib';
import { ReturningImage } from '../returning-image/returning-image';

export type MiniPosterFanSize = 'card' | 'row';

export interface MiniPoster {
  key: string;
  src: string;
}

interface Tilt {
  rest: number;
  open: number;
  shiftOpen?: number;
}

interface FanGeometry {
  anchor: string;
  poster: string;
  backPoster: string;
  pixels: { width: number; height: number };
  solo: Tilt;
  front: Tilt;
  back: Tilt;
}

const FAN_GEOMETRY: Record<MiniPosterFanSize, FanGeometry> = {
  card: {
    anchor:
      'bottom-[-6px] left-[calc(100%-15px)] h-10.5 w-[39px] [--fan-ring:var(--background)] md:left-[calc(100%-18px)] md:h-12 md:w-11',
    poster: 'h-10.5 w-7 rounded-md md:h-12 md:w-8',
    backPoster: 'bottom-0.5 left-[11px] md:left-3',
    pixels: { width: 32, height: 48 },
    solo: { rest: 6, open: 9 },
    front: { rest: -6, open: -9 },
    back: { rest: 4, open: 7, shiftOpen: 3 },
  },
  row: {
    anchor:
      'bottom-[-4px] left-[calc(100%-11px)] h-[30px] w-7 [--fan-ring:var(--surface)] md:[--fan-ring:var(--background)]',
    poster: 'h-[30px] w-5 rounded',
    backPoster: 'bottom-0.5 left-2',
    pixels: { width: 20, height: 30 },
    solo: { rest: 3, open: 6 },
    front: { rest: -3, open: -6 },
    back: { rest: 2, open: 5, shiftOpen: 3 },
  },
};

const POSTER =
  'absolute bg-default object-cover [--fan-shift:0px] [--fan-tilt:var(--fan-rest)] [transform:translateX(var(--fan-shift))_rotate(var(--fan-tilt))] transition-transform duration-220 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none group-hover/fan-host:[--fan-shift:var(--fan-shift-open)] group-hover/fan-host:[--fan-tilt:var(--fan-open)]';

const RING = 'shadow-[0_0_0_2px_var(--fan-ring)]';

const RAISED = 'shadow-[0_0_0_2px_var(--fan-ring),0_3px_8px_rgb(0_0_0/0.45)]';

const BACK_POSTER_DELAY_MS = 60;

function tiltStyle(tilt: Tilt, delayMs: number): CSSProperties {
  return {
    '--fan-rest': `${tilt.rest}deg`,
    '--fan-open': `${tilt.open}deg`,
    '--fan-shift-open': `${tilt.shiftOpen ?? 0}px`,
    animationDelay: `${delayMs}ms`,
  } as CSSProperties;
}

interface FanPosterProps {
  poster: MiniPoster;
  geometry: FanGeometry;
  style: CSSProperties;
  className: string;
  onBroken: (key: string) => void;
}

function FanPoster({ poster, geometry, style, className, onBroken }: FanPosterProps) {
  return (
    <ReturningImage
      src={poster.src}
      alt=""
      width={geometry.pixels.width}
      height={geometry.pixels.height}
      unoptimized
      loading="lazy"
      onError={() => onBroken(poster.key)}
      style={style}
      className={className}
    />
  );
}

interface MiniPosterFanProps {
  posters: readonly MiniPoster[];
  size: MiniPosterFanSize;
  isEntering: boolean;
  enterDelayMs: number;
}

export function MiniPosterFan({ posters, size, isEntering, enterDelayMs }: MiniPosterFanProps) {
  const [brokenKeys, setBrokenKeys] = useState<ReadonlySet<string>>(() => new Set());
  const geometry = FAN_GEOMETRY[size];
  const [front, back] = posters.filter((poster) => !brokenKeys.has(poster.key));
  if (!front) return null;

  const markBroken = (key: string) => setBrokenKeys((keys) => new Set(keys).add(key));
  const posterClass = cn(
    POSTER,
    geometry.poster,
    isEntering && 'animate-poster-slide-in motion-reduce:animate-none',
  );

  return (
    <span aria-hidden className={cn('pointer-events-none absolute', geometry.anchor)}>
      {back ? (
        <FanPoster
          poster={back}
          geometry={geometry}
          onBroken={markBroken}
          style={tiltStyle(geometry.back, enterDelayMs + BACK_POSTER_DELAY_MS)}
          className={cn(posterClass, geometry.backPoster, RING)}
        />
      ) : null}
      <FanPoster
        poster={front}
        geometry={geometry}
        onBroken={markBroken}
        style={tiltStyle(back ? geometry.front : geometry.solo, enterDelayMs)}
        className={cn(posterClass, 'bottom-0 left-0', RAISED)}
      />
    </span>
  );
}
