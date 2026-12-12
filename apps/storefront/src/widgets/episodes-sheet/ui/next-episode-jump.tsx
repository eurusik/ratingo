'use client';

import { Button } from '@heroui/react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, type LucideIcon } from 'lucide-react';
import { episodeShortCode, type Episode } from '@/entities/episode';
import { interpolate, useTranslation } from '@/shared/i18n';
import type { JumpDirection } from '../model/reveal-next';

const ARROWS: Record<JumpDirection, LucideIcon> = {
  up: ArrowUp,
  down: ArrowDown,
  back: ArrowLeft,
  forward: ArrowRight,
};

interface NextEpisodeJumpProps {
  episode: Episode;
  direction: JumpDirection;
  onJump: () => void;
}

export function NextEpisodeJump({ episode, direction, onJump }: NextEpisodeJumpProps) {
  const { dict } = useTranslation();
  const fullCode = interpolate(dict.episodes.seasonEpisode, {
    season: episode.seasonNumber,
    episode: episode.number,
  });
  const isAcrossSeasons = direction === 'back' || direction === 'forward';
  const code = isAcrossSeasons ? fullCode : episodeShortCode(episode, dict);
  const text = interpolate(dict.episodes.toEpisode, { code });
  const Arrow = ARROWS[direction];

  return (
    <div className="pointer-events-none mb-2 flex justify-center">
      <Button
        variant="ghost"
        onPress={onJump}
        aria-label={interpolate(dict.episodes.toEpisodeLabel, { text, code: fullCode })}
        className="pointer-events-auto h-11 gap-2 rounded-full bg-surface-tertiary ps-3.5 pe-4.5 text-sm font-bold text-surface-tertiary-foreground tabular-nums shadow-overlay hover:bg-default motion-safe:animate-rise-in"
      >
        <Arrow aria-hidden className="size-4.5 text-accent" strokeWidth={2.4} />
        {text}
      </Button>
    </div>
  );
}
