'use client';

import type { ReactNode } from 'react';
import type { ImageKind, ImageUrls } from '@/shared/api';
import { FixCard, type CardTone } from './fix-card';
import { PictureFrame } from './picture-frame';
import { NamedLanguage } from './named-language';

const PAIR: Record<ImageKind, string> = {
  poster: 'grid grid-cols-2 gap-3 md:max-w-100',
  backdrop: 'grid gap-3 md:grid-cols-2',
};

const CARD: Record<ImageKind, string> = {
  poster: 'justify-between gap-2.5',
  backdrop:
    'max-md:grid max-md:grid-cols-[4.5rem_minmax(0,1fr)] max-md:items-start gap-3 md:justify-between',
};

const SIZES: Record<ImageKind, string> = { poster: '180px', backdrop: '320px' };

export function PicturePair({ kind, children }: { kind: ImageKind; children: ReactNode }) {
  return <div className={PAIR[kind]}>{children}</div>;
}

interface PictureCardProps {
  kind: ImageKind;
  label: ReactNode;
  tone?: CardTone;
  picture: { image: ImageUrls; language?: string | null } | null;
  emptyText: string;
  brokenText?: string;
}

export function PictureCard({
  kind,
  label,
  tone,
  picture,
  emptyText,
  brokenText,
}: PictureCardProps) {
  return (
    <FixCard label={label} tone={tone} className={CARD[kind]}>
      {picture ? (
        <div className="flex min-w-0 flex-col gap-2">
          <PictureFrame
            key={picture.image.medium}
            kind={kind}
            image={picture.image}
            sizes={SIZES[kind]}
            brokenText={brokenText}
            className="w-full rounded-[14px]"
          />
          {kind === 'poster' || picture.language ? (
            <div className="flex h-5 items-center text-[13px] text-muted">
              {picture.language ? (
                <NamedLanguage language={picture.language} use="picture" />
              ) : null}
            </div>
          ) : null}
        </div>
      ) : (
        <p className="text-[15px] leading-normal text-muted">{emptyText}</p>
      )}
    </FixCard>
  );
}
