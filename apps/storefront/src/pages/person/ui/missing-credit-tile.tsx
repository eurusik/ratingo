'use client';

import { MediaPoster, type PosterLoadPriority } from '@/entities/media';
import type { MediaType } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';

interface MissingCreditTileProps {
  type: MediaType;
  title: string;
  posterUrl?: string;
  posterSize: 'rank' | 'grid';
  loadPriority?: PosterLoadPriority;
}

export function MissingCreditTile({
  type,
  title,
  posterUrl,
  posterSize,
  loadPriority,
}: MissingCreditTileProps) {
  const { dict } = useTranslation();

  return (
    <div className="flex min-w-0 flex-col gap-1.5 text-muted md:gap-2">
      <span className={posterUrl ? 'block opacity-75' : 'block'}>
        <MediaPoster
          type={type}
          posterUrl={posterUrl}
          size={posterSize}
          loadPriority={loadPriority}
        />
      </span>
      <span className="line-clamp-2 min-h-[2lh] text-[13px] leading-tight font-semibold break-words md:text-sm">
        {title}
      </span>
      <span className="-mt-1 text-xs">{dict.personPage.notInCatalog}</span>
    </div>
  );
}
