'use client';

import { MediaPoster } from '@/entities/media';
import type { MediaType } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';

interface MissingCreditTileProps {
  type: MediaType;
  title: string;
  posterSize: 'rank' | 'grid';
}

export function MissingCreditTile({ type, title, posterSize }: MissingCreditTileProps) {
  const { dict } = useTranslation();

  return (
    <div className="flex min-w-0 flex-col gap-1.5 text-muted md:gap-2">
      <MediaPoster type={type} size={posterSize} />
      <span className="line-clamp-2 min-h-[2lh] text-[13px] leading-tight font-semibold break-words md:text-sm">
        {title}
      </span>
      <span className="-mt-1 text-xs">{dict.personPage.notInCatalog}</span>
    </div>
  );
}
