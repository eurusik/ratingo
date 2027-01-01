'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { ScrollShadow } from '@heroui/react';
import { Play } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { NamedLanguage, nameOfLanguage } from '@/entities/fix';
import { youtubeThumbnailUrl } from '@/shared/config';
import { interpolate, useTranslation } from '@/shared/i18n';
import { preloadWhenIdle } from '@/shared/lib';
import { AppearingReveal, ReturningImage } from '@/shared/ui';
import type { Trailer } from '../model/trailers';
import { FOOTAGE_RAIL, FOOTAGE_THUMB } from './footage-layout';
import { useIsRefreshArriving } from './refresh/page-refresh';

const loadTrailerPlayer = () => import('./trailer-player').then((module) => module.TrailerPlayer);

const TrailerPlayer = dynamic(loadTrailerPlayer, { ssr: false });

function TrailerThumb({ trailer, onPlay }: { trailer: Trailer; onPlay: () => void }) {
  const { dict, locale } = useTranslation();

  return (
    <button
      type="button"
      onClick={onPlay}
      aria-label={interpolate(dict.details.trailers.watch, {
        title: trailer.title,
        language: nameOfLanguage(trailer.language, 'trailer', dict, locale),
      })}
      className={cn(FOOTAGE_THUMB, 'flex w-70 flex-col gap-2 text-start text-foreground md:w-full')}
    >
      <span className="relative block aspect-video w-full overflow-hidden rounded-[14px] bg-surface-secondary md:rounded-2xl">
        <ReturningImage
          src={youtubeThumbnailUrl(trailer.key)}
          alt=""
          fill
          unoptimized
          sizes="(min-width: 48rem) 50vw, 280px"
          className="object-cover"
        />
        <span
          aria-hidden
          className="absolute top-1/2 left-1/2 flex size-13 -translate-1/2 items-center justify-center rounded-full bg-background/70 text-foreground md:size-15"
        >
          <Play className="size-5.5 fill-current" />
        </span>
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="line-clamp-2 text-sm font-semibold break-words">{trailer.title}</span>
        <NamedLanguage
          use="trailer"
          language={trailer.language}
          className="text-[13px] text-muted"
        />
      </span>
    </button>
  );
}

function TrailerCard(props: { trailer: Trailer; onPlay: () => void }) {
  const isArriving = useIsRefreshArriving();
  const [isNew] = useState(isArriving);
  return (
    <AppearingReveal isEnabled={isNew}>
      <TrailerThumb {...props} />
    </AppearingReveal>
  );
}

export function TrailersRail({ trailers }: { trailers: Trailer[] }) {
  const [selected, setSelected] = useState<Trailer | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const rail = useRef<HTMLDivElement>(null);
  const firstKey = trailers[0]?.key;
  const lastFirstKey = useRef(firstKey);
  useEffect(() => preloadWhenIdle(loadTrailerPlayer), []);
  useLayoutEffect(() => {
    if (lastFirstKey.current === firstKey) return;
    lastFirstKey.current = firstKey;
    rail.current?.scrollTo?.({ left: 0 });
  }, [firstKey]);

  const play = (trailer: Trailer) => {
    setSelected(trailer);
    setIsPlaying(true);
  };

  return (
    <>
      <ScrollShadow
        ref={rail}
        orientation="horizontal"
        visibility="none"
        hideScrollBar
        className={cn(FOOTAGE_RAIL, 'md:overflow-visible')}
      >
        <ul className="flex w-max gap-2.5 px-4 md:grid md:w-full md:grid-cols-2 md:gap-4 md:px-0 xl:grid-cols-3">
          {trailers.map((trailer) => (
            <li key={trailer.key} className="snap-start">
              <TrailerCard trailer={trailer} onPlay={() => play(trailer)} />
            </li>
          ))}
        </ul>
      </ScrollShadow>
      {selected ? (
        <TrailerPlayer trailer={selected} isOpen={isPlaying} onClose={() => setIsPlaying(false)} />
      ) : null}
    </>
  );
}
