'use client';

import type { ReactNode } from 'react';
import { Skeleton } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import type { FixablePicture, ImageKind, TitleImage } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { Reveal, ShowMore } from '@/shared/ui';
import { CurrentTile, PictureTile } from './picture-tile';

const GRID: Record<ImageKind, string> = {
  poster:
    'grid grid-cols-3 gap-x-2.5 gap-y-3.5 p-1 max-[360px]:grid-cols-2 md:grid-cols-5 md:gap-x-3.5',
  backdrop: 'grid grid-cols-2 gap-x-2.5 gap-y-3.5 p-1 md:grid-cols-3 md:gap-x-3.5',
};

const RATIO: Record<ImageKind, string> = { poster: 'aspect-2/3', backdrop: 'aspect-video' };

const SKELETON_TILES: Record<ImageKind, number> = { poster: 9, backdrop: 6 };

export const PICTURES_AT_ONCE = 30;

export function PictureGridSkeleton({ kind }: { kind: ImageKind }) {
  return (
    <div aria-hidden className={GRID[kind]}>
      {Array.from({ length: SKELETON_TILES[kind] }, (_, index) => (
        <div key={index} className="flex flex-col gap-1.5">
          <Skeleton className={cn('w-full rounded-[14px]', RATIO[kind])} />
          {kind === 'poster' ? (
            <span className="flex h-5 items-center">
              <Skeleton className="h-3 w-3/5 rounded-full" />
            </span>
          ) : null}
        </div>
      ))}
    </div>
  );
}

interface PictureGridProps {
  kind: ImageKind;
  upload: ReactNode;
  current: FixablePicture | null;
  currentLanguage: string | null;
  pictures: readonly TitleImage[];
  picked?: TitleImage;
  shown: number;
  onShowMore: () => void;
  onPick: (picture: TitleImage) => void;
  onEditCurrent?: () => void;
}

export function PictureGrid({
  kind,
  upload,
  current,
  currentLanguage,
  pictures,
  picked,
  shown,
  onShowMore,
  onPick,
  onEditCurrent,
}: PictureGridProps) {
  const { dict } = useTranslation();

  return (
    <Reveal className="flex flex-col gap-4.5">
      <ul className={GRID[kind]}>
        {upload ? <li>{upload}</li> : null}
        {current?.image ? (
          <li>
            <CurrentTile
              kind={kind}
              image={current.image}
              language={currentLanguage}
              onEdit={onEditCurrent}
            />
          </li>
        ) : null}
        {pictures.slice(0, shown).map((picture, index) => (
          <li key={picture.path}>
            <PictureTile
              kind={kind}
              picture={picture}
              position={index + 1}
              isPicked={picture.path === picked?.path}
              onPick={onPick}
            />
          </li>
        ))}
      </ul>
      <ShowMore
        hasMore={shown < pictures.length}
        label={dict.fixPicture.showMore}
        loadingLabel={dict.common.loading}
        rearmKey={shown}
        hasBackToTop={false}
        onMore={onShowMore}
      />
    </Reveal>
  );
}
