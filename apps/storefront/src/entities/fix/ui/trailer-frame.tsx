'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { ImageOff, Play } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { youtubeThumbnailUrl } from '@/shared/config';
import { ReturningImage } from '@/shared/ui';

const YOUTUBE_PLACEHOLDER_WIDTH = 120;

type FrameState = 'loading' | 'shown' | 'dead' | 'failed';

interface TrailerFrameProps {
  videoKey: string;
  sizes: string;
  isLarge?: boolean;
  className?: string;
  onDead?: () => void;
}

export function TrailerFrame({ videoKey, sizes, isLarge, className, onDead }: TrailerFrameProps) {
  const [state, setState] = useState<FrameState>('loading');
  const frame = useRef<HTMLSpanElement>(null);
  const settle = () => {
    const width = frame.current?.querySelector('img')?.naturalWidth ?? 0;
    if (width === 0) return;
    const isDead = width <= YOUTUBE_PLACEHOLDER_WIDTH;
    setState(isDead ? 'dead' : 'shown');
    if (isDead) onDead?.();
  };
  const settleIfReady = useEffectEvent(settle);
  useEffect(() => settleIfReady(), []);

  return (
    <span
      ref={frame}
      className={cn('relative block aspect-video shrink-0 overflow-hidden bg-default', className)}
    >
      {state === 'dead' || state === 'failed' ? (
        <span className="flex size-full items-center justify-center text-muted">
          <ImageOff aria-hidden className="size-5" />
        </span>
      ) : (
        <ReturningImage
          fill
          unoptimized
          src={youtubeThumbnailUrl(videoKey)}
          sizes={sizes}
          alt=""
          loading="lazy"
          onLoad={settle}
          onError={() => setState('failed')}
          className={cn(
            'object-cover transition-opacity duration-200 motion-reduce:transition-none',
            state === 'loading' && 'opacity-0',
          )}
        />
      )}
      {state === 'dead' ? null : (
        <span
          aria-hidden
          className={cn(
            'absolute top-1/2 left-1/2 flex -translate-1/2 items-center justify-center rounded-full bg-background/70 text-foreground',
            isLarge ? 'size-13' : 'size-7',
          )}
        >
          <Play className={cn('fill-current', isLarge ? 'size-5.5' : 'size-3')} />
        </span>
      )}
    </span>
  );
}
