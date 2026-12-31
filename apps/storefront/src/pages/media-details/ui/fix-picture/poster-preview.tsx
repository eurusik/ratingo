'use client';

import type { ReactNode } from 'react';
import { Skeleton } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { NamedLanguage, PictureFrame } from '@/entities/fix';
import type { ImageUrls, TitleImage } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';

interface PosterArtProps {
  image: ImageUrls | null;
  sizes: string;
  className: string;
}

function PosterArt({ image, sizes, className }: PosterArtProps) {
  return image ? (
    <PictureFrame
      key={image.medium}
      kind="poster"
      image={image}
      sizes={sizes}
      className={className}
    />
  ) : (
    <Skeleton className={cn('aspect-2/3', className)} />
  );
}

export interface CurrentPicture {
  image: ImageUrls;
  language: string | null;
}

interface PosterShowcaseProps {
  image: ImageUrls | null;
  current: CurrentPicture | null;
  isCompact?: boolean;
  children: ReactNode;
}

export function PosterShowcase({
  image,
  current,
  isCompact = false,
  children,
}: PosterShowcaseProps) {
  const { preview, onSite } = useTranslation().dict.fixPicture;

  return (
    <div className="flex flex-col gap-5 md:grid md:grid-cols-[240px_minmax(0,1fr)] md:gap-7">
      <div className="flex items-end justify-center gap-4 md:block">
        <PosterArt
          image={image}
          sizes="240px"
          className={cn('rounded-[20px] md:w-60', isCompact ? 'w-[min(10.5rem,20dvh)]' : 'w-54')}
        />
        <div className="flex flex-col gap-1.5 md:hidden">
          <PosterArt image={image} sizes="72px" className="w-18 rounded-xl" />
          <p className="text-[13px] leading-5 text-muted">{preview.inListsShort}</p>
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-4.5">
        {children}
        <div className="hidden items-center gap-3.5 md:flex">
          <PosterArt image={image} sizes="64px" className="w-16 rounded-xl" />
          <p className="text-[15px] leading-snug text-muted">{preview.inLists}</p>
        </div>
        {current ? (
          <div className="flex items-center gap-3.5 rounded-[20px] bg-surface-secondary p-3.5">
            <PictureFrame
              kind="poster"
              image={current.image}
              sizes="40px"
              className="w-10 rounded-lg"
            />
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="flex flex-wrap items-center gap-x-2 text-[13px] text-muted">
                <span className="font-semibold">{onSite}</span>
                {current.language ? (
                  <NamedLanguage language={current.language} use="picture" />
                ) : null}
              </p>
              <p className="text-[15px] leading-snug">{preview.canReturn}</p>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

interface PosterPreviewProps {
  picture: TitleImage;
  current: CurrentPicture | null;
}

export function PosterPreview({ picture, current }: PosterPreviewProps) {
  const { preview, size } = useTranslation().dict.fixPicture;
  const { image, width, height, language } = picture;

  return (
    <PosterShowcase image={image} current={current}>
      <div className="flex flex-col gap-1">
        <h3 className="text-lg leading-tight font-bold">{preview.posterFromTmdb}</h3>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-muted">
          {language ? <NamedLanguage language={language} use="picture" /> : null}
          <span className="tabular-nums">{interpolate(size, { width, height })}</span>
        </p>
      </div>
    </PosterShowcase>
  );
}
