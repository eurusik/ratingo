'use client';

import { useState } from 'react';
import { Button } from '@heroui/react';
import { Check } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { NO_TEXT_LANGUAGE, PictureFrame, PictureLanguage } from '@/entities/fix';
import type { ImageKind, ImageUrls, TitleImage } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import { languageName } from '@/shared/lib';
import { RETURN_FOCUS } from '../fix-steps/step-screen';

const SIZES: Record<ImageKind, string> = {
  poster: '(min-width: 768px) 120px, 33vw',
  backdrop: '(min-width: 768px) 200px, 50vw',
};

const TILE = 'flex w-full flex-col items-stretch gap-1.5';

export function CurrentTile({ kind, image }: { kind: ImageKind; image: ImageUrls }) {
  const { dict } = useTranslation();

  return (
    <div className={TILE}>
      <span className="relative block rounded-[14px] outline-2 outline-offset-2 outline-accent">
        <PictureFrame
          kind={kind}
          image={image}
          sizes={SIZES[kind]}
          className="w-full rounded-[14px]"
        />
        <span
          aria-hidden
          className="absolute end-1.5 top-1.5 flex size-6 items-center justify-center rounded-full bg-accent text-accent-foreground"
        >
          <Check className="size-3.5" strokeWidth={3} />
        </span>
      </span>
      <span className="truncate text-[13px] leading-5 font-semibold text-accent">
        {dict.fixPicture.onSite}
      </span>
    </div>
  );
}

function useTileLabel(kind: ImageKind, picture: TitleImage, position: number): string {
  const { dict, locale } = useTranslation();
  const { filter, tile } = dict.fixPicture;
  const { language, width, height } = picture;
  const languageLabel = language === NO_TEXT_LANGUAGE ? filter.noText : null;

  return [
    interpolate(tile[kind], { position }),
    languageLabel ?? (language ? languageName(language, locale) : null),
    interpolate(dict.fixPicture.size, { width, height }),
  ]
    .filter(Boolean)
    .join(', ');
}

interface PictureTileProps {
  kind: ImageKind;
  picture: TitleImage;
  position: number;
  isPicked: boolean;
  onPick: (picture: TitleImage) => void;
}

export function PictureTile({ kind, picture, position, isPicked, onPick }: PictureTileProps) {
  const label = useTileLabel(kind, picture, position);
  const [isBroken, setIsBroken] = useState(false);
  const hasCaption = kind === 'poster' || picture.language !== NO_TEXT_LANGUAGE;

  return (
    <Button
      variant="ghost"
      aria-label={label}
      isDisabled={isBroken}
      onPress={() => onPick(picture)}
      {...(isPicked ? RETURN_FOCUS : {})}
      className={cn(
        TILE,
        'h-auto rounded-[14px] bg-transparent p-0 text-start font-normal hover:bg-transparent hover:opacity-85',
      )}
    >
      <PictureFrame
        kind={kind}
        image={picture.image}
        sizes={SIZES[kind]}
        className="w-full rounded-[14px]"
        onBroken={() => setIsBroken(true)}
      />
      {hasCaption ? (
        <PictureLanguage language={picture.language} className="text-[13px] leading-5 text-muted" />
      ) : null}
    </Button>
  );
}
