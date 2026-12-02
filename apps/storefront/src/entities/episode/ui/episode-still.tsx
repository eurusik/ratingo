import { tmdbStillUrl } from '@/shared/config';
import { StillFrame, type StillSize } from '@/shared/ui';
import type { Episode } from '../model/season';

interface EpisodeStillProps {
  episode: Episode;
  badge: string;
  size: StillSize;
  isDimmed?: boolean;
  isPriority?: boolean;
}

export function EpisodeStill({
  episode,
  badge,
  size,
  isDimmed = false,
  isPriority = false,
}: EpisodeStillProps) {
  return (
    <StillFrame
      src={tmdbStillUrl(episode.stillPath, size === 'hero' ? 'w780' : 'w300')}
      size={size}
      isDimmed={isDimmed}
      isPriority={isPriority}
    >
      <span className="absolute start-1.5 bottom-1.5 inline-flex h-5 items-center rounded-md bg-black/80 px-1.5 text-xs font-extrabold text-white tabular-nums">
        {badge}
      </span>
    </StillFrame>
  );
}
