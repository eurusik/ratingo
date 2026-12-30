'use client';

import { PictureFrame, PictureLanguage } from '@/entities/fix';
import type { ImageUrls, TitleImage } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';

interface PosterPreviewProps {
  picture: TitleImage;
  current: ImageUrls | null;
}

export function PosterPreview({ picture, current }: PosterPreviewProps) {
  const { dict } = useTranslation();
  const copy = dict.fixPicture.preview;
  const { image, width, height, language } = picture;

  return (
    <div className="flex flex-col gap-5 md:grid md:grid-cols-[240px_minmax(0,1fr)] md:gap-7">
      <PictureFrame
        kind="poster"
        image={image}
        sizes="240px"
        className="mx-auto w-[min(56vw,240px)] rounded-[20px] md:mx-0 md:w-60"
      />
      <div className="flex min-w-0 flex-col gap-4.5">
        <div className="flex flex-col gap-1">
          <h3 className="text-lg leading-tight font-bold">{copy.posterFromTmdb}</h3>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-muted">
            <PictureLanguage language={language} />
            <span className="tabular-nums">
              {interpolate(dict.fixPicture.size, { width, height })}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-3.5">
          <PictureFrame kind="poster" image={image} sizes="64px" className="w-16 rounded-xl" />
          <p className="text-[15px] leading-snug text-muted">{copy.inLists}</p>
        </div>
        {current ? (
          <div className="flex items-center gap-3.5 rounded-[20px] bg-surface-secondary p-3.5">
            <PictureFrame kind="poster" image={current} sizes="40px" className="w-10 rounded-lg" />
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="text-[13px] font-semibold text-muted">{dict.fixPicture.onSite}</p>
              <p className="text-[15px] leading-snug">{copy.canReturn}</p>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
