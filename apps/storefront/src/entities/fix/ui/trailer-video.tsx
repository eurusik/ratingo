'use client';

import { useState } from 'react';
import { Button } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { youtubeEmbedUrl } from '@/shared/config';
import { interpolate, useTranslation } from '@/shared/i18n';
import { TrailerFrame } from './trailer-frame';

const FRAME = 'aspect-video w-full overflow-hidden rounded-[14px] bg-default';

interface TrailerVideoProps {
  videoKey: string;
  name: string;
  sizes: string;
}

export function TrailerVideo({ videoKey, name, sizes }: TrailerVideoProps) {
  const { dict } = useTranslation();
  const [isPlaying, setIsPlaying] = useState(false);
  const [isDead, setIsDead] = useState(false);

  if (isPlaying) {
    return (
      <iframe
        src={youtubeEmbedUrl(videoKey)}
        title={name}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        className={cn(FRAME, 'shrink-0 border-0')}
      />
    );
  }
  return (
    <Button
      variant="ghost"
      isDisabled={isDead}
      aria-label={interpolate(dict.fixTrailer.watch, { name })}
      onPress={() => setIsPlaying(true)}
      className={cn(FRAME, 'h-auto shrink-0 p-0 hover:opacity-85')}
    >
      <TrailerFrame
        isLarge
        videoKey={videoKey}
        sizes={sizes}
        onDead={() => setIsDead(true)}
        className="w-full"
      />
    </Button>
  );
}
