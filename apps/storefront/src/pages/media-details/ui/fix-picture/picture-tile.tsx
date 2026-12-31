'use client';

import { useState } from 'react';
import { Button } from '@heroui/react';
import { Check } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { NO_TEXT_LANGUAGE, NamedLanguage, PictureFrame, nameOfLanguage } from '@/entities/fix';
import type { ImageKind, ImageUrls, TitleImage } from '@/shared/api';
import { isOwnImagePath } from '@/shared/config';
import { interpolate, useTranslation } from '@/shared/i18n';
import { RETURN_FOCUS } from '../fix-steps/step-screen';

const SIZES: Record<ImageKind, string> = {
  poster: '(min-width: 768px) 120px, 33vw',
  backdrop: '(min-width: 768px) 200px, 50vw',
};

const TILE = 'flex w-full flex-col items-stretch gap-1.5';

const PRESSABLE_TILE = cn(
  TILE,
  'h-auto rounded-[14px] bg-transparent p-0 text-start font-normal hover:bg-transparent hover:opacity-85',
);

const CAPTION = 'text-[13px] leading-5';

function isLanguageShown(kind: ImageKind, language: string | null): language is string {
  return language !== null && !(kind === 'backdrop' && language === NO_TEXT_LANGUAGE);
}

interface CurrentTileProps {
  kind: ImageKind;
  image: ImageUrls;
  language: string | null;
  onEdit?: () => void;
}

export function CurrentTile({ kind, image, language, onEdit }: CurrentTileProps) {
  const { dict, locale } = useTranslation();
  const { onSite, own } = dict.fixPicture;
  const named = isLanguageShown(kind, language) ? language : null;
  const content = (
    <>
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
      <span className="flex min-w-0 flex-col">
        <span className={cn(CAPTION, 'truncate font-semibold text-accent')}>{onSite}</span>
        {named ? (
          <NamedLanguage language={named} use="picture" className={cn(CAPTION, 'text-muted')} />
        ) : null}
      </span>
    </>
  );

  return onEdit ? (
    <Button
      variant="ghost"
      aria-label={[
        `${onSite}. ${own.title[kind]}`,
        named ? nameOfLanguage(named, 'picture', dict, locale) : null,
      ]
        .filter(Boolean)
        .join(', ')}
      onPress={onEdit}
      className={PRESSABLE_TILE}
    >
      {content}
    </Button>
  ) : (
    <div className={TILE}>{content}</div>
  );
}

function useTileLabel(kind: ImageKind, picture: TitleImage, position: number): string {
  const { dict, locale } = useTranslation();
  const { tile, size, own } = dict.fixPicture;
  const { path, language, width, height } = picture;

  return [
    interpolate(tile[kind], { position }),
    isOwnImagePath(path) ? own.mark : null,
    language ? nameOfLanguage(language, 'picture', dict, locale) : null,
    interpolate(size, { width, height }),
  ]
    .filter(Boolean)
    .join(', ');
}

function TileCaption({ kind, picture }: { kind: ImageKind; picture: TitleImage }) {
  const { mark } = useTranslation().dict.fixPicture.own;
  const { path, language } = picture;

  if (isLanguageShown(kind, language)) {
    return (
      <NamedLanguage language={language} use="picture" className={cn(CAPTION, 'text-muted')} />
    );
  }
  return isOwnImagePath(path) ? <span className={cn(CAPTION, 'text-muted')}>{mark}</span> : null;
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

  return (
    <Button
      variant="ghost"
      aria-label={label}
      isDisabled={isBroken}
      onPress={() => onPick(picture)}
      {...(isPicked ? RETURN_FOCUS : {})}
      className={PRESSABLE_TILE}
    >
      <PictureFrame
        kind={kind}
        image={picture.image}
        sizes={SIZES[kind]}
        className="w-full rounded-[14px]"
        onBroken={() => setIsBroken(true)}
      />
      <TileCaption kind={kind} picture={picture} />
    </Button>
  );
}
