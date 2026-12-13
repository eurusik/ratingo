'use client';

import { MediaPoster, type PosterLoadPriority } from '@/entities/media';
import type { PersonCredit } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import { useMissingTitleOpener } from '../model/missing-title-opener';

interface MissingCreditTileProps {
  credit: PersonCredit;
  title: string;
  posterSize: 'rank' | 'grid';
  loadPriority?: PosterLoadPriority;
  isEpisodic?: boolean;
}

export function MissingCreditTile({
  credit,
  title,
  posterSize,
  loadPriority,
  isEpisodic = false,
}: MissingCreditTileProps) {
  const { dict } = useTranslation();
  const openMissingTitle = useMissingTitleOpener();
  const posterUrl = credit.poster?.small;

  return (
    <button
      type="button"
      aria-label={interpolate(dict.personPage.openMissing, { title })}
      onClick={() =>
        openMissingTitle({ type: credit.mediaType, tmdbId: credit.tmdbId, title, posterUrl })
      }
      className="flex w-full min-w-0 cursor-pointer flex-col gap-1.5 rounded-xl text-start text-foreground transition-opacity outline-none hover:opacity-85 focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-focus active:opacity-70 md:gap-2"
    >
      <span className="block">
        <MediaPoster
          type={credit.mediaType}
          posterUrl={posterUrl}
          size={posterSize}
          loadPriority={loadPriority}
        />
      </span>
      <span className="line-clamp-2 min-h-[2lh] text-[13px] leading-tight font-semibold break-words md:text-sm">
        {title}
      </span>
      <span className="flex min-h-6 items-center">
        {isEpisodic ? (
          <span className="shrink-0 text-xs text-muted">{dict.personPage.episodic}</span>
        ) : null}
      </span>
    </button>
  );
}
