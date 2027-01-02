'use client';

import { useState, type CSSProperties } from 'react';
import { Spinner } from '@heroui/react';
import { ImageOff } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { tmdbImageUrl, tmdbSrcSet, type TmdbBackdropWidth } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { ReturningImage } from '@/shared/ui';
import { aspectRatioOf, type TitleStill } from '@/pages/media-details/model/stills/stills';
import { previewSourceOf } from './still-thumb';
import { VIEWER_ACTION } from './viewer-bars';

type ImageState = 'loading' | 'loaded' | 'failed';

const FULL_WIDTHS: readonly TmdbBackdropWidth[] = ['w1280', 'w1920'];
const LAYER = 'pointer-events-none absolute inset-0 size-full rounded-[inherit] object-contain';
const PICTURE_ATTRIBUTE = 'data-still-picture';

export function pictureIn(slide: Element | undefined): HTMLElement | null {
  return slide?.querySelector<HTMLElement>(`[${PICTURE_ATTRIBUTE}]`) ?? null;
}

export function measuredRatioOf(image: HTMLImageElement | null | undefined): number | undefined {
  return image && image.naturalHeight > 0 ? image.naturalWidth / image.naturalHeight : undefined;
}

export async function whenReadyToPaint(picture: HTMLElement | null): Promise<void> {
  await picture?.querySelector('img')?.decode?.();
}

function FadingLayer({
  src,
  srcSet,
  onSettle,
}: {
  src: string;
  srcSet?: string;
  onSettle?: (state: ImageState) => void;
}) {
  const [isLoaded, setIsLoaded] = useState(false);

  return (
    <ReturningImage
      src={src}
      srcSet={srcSet}
      alt=""
      fill
      unoptimized
      loading="eager"
      sizes="100vw"
      draggable={false}
      onLoad={() => {
        setIsLoaded(true);
        onSettle?.('loaded');
      }}
      onError={() => onSettle?.('failed')}
      className={cn(
        LAYER,
        'transition-opacity duration-200 motion-reduce:transition-none',
        !isLoaded && 'opacity-0',
      )}
    />
  );
}

function StillLayers({
  path,
  description,
  previewSizes,
  isZoomed,
  onMeasure,
  onRetry,
}: {
  path: string;
  description: string;
  previewSizes: string;
  isZoomed: boolean;
  onMeasure: (ratio: number | undefined) => void;
  onRetry: () => void;
}) {
  const { dict } = useTranslation();
  const [preview, setPreview] = useState<ImageState>('loading');
  const [full, setFull] = useState<ImageState>('loading');
  const fullSrc = tmdbImageUrl(path, 'w1280');

  if (preview === 'failed' && full === 'failed') {
    return (
      <span className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center">
        <ImageOff aria-hidden className="size-8 text-white/60" />
        <span role="status" className="text-[17px] font-semibold">
          {dict.details.stills.imageFailed}
        </span>
        <button
          type="button"
          onClick={onRetry}
          className={cn(VIEWER_ACTION, 'min-h-tap px-5 text-[15px] font-semibold')}
        >
          {dict.common.retry}
        </button>
      </span>
    );
  }

  return (
    <>
      <ReturningImage
        {...previewSourceOf(path)}
        alt={description}
        fill
        unoptimized
        loading="eager"
        sizes={previewSizes}
        draggable={false}
        onLoad={(image) => {
          onMeasure(measuredRatioOf(image));
          setPreview('loaded');
        }}
        onError={() => setPreview('failed')}
        className={LAYER}
      />
      <FadingLayer src={fullSrc} srcSet={tmdbSrcSet(fullSrc, FULL_WIDTHS)} onSettle={setFull} />
      {isZoomed ? <FadingLayer src={tmdbImageUrl(path, 'w1920')} /> : null}
      {full === 'loading' ? (
        <span
          aria-hidden
          className="absolute inset-0 flex items-center justify-center transition-opacity delay-500 duration-200 starting:opacity-0"
        >
          <Spinner color="current" />
        </span>
      ) : null}
    </>
  );
}

interface StillSlideProps {
  still: TitleStill;
  description: string;
  previewSizes: string;
  isCurrent: boolean;
  isNear: boolean;
  isZoomed: boolean;
  startRatio?: number;
}

export function StillSlide({
  still,
  description,
  previewSizes,
  isCurrent,
  isNear,
  isZoomed,
  startRatio,
}: StillSlideProps) {
  const [attempt, setAttempt] = useState(0);
  const [measured, setMeasured] = useState(startRatio);
  const style: CSSProperties & { '--still-ratio': number } = {
    '--still-ratio': aspectRatioOf(still, measured),
  };

  return (
    <li
      inert={!isCurrent}
      style={style}
      className="flex h-full w-full shrink-0 snap-center snap-always items-center justify-center [--still-gap:0px] pointer-fine:px-32 pointer-fine:[--still-gap:12rem]"
    >
      <span
        {...{ [PICTURE_ATTRIBUTE]: '' }}
        className="relative block aspect-(--still-ratio) w-full max-w-[calc((100dvh-var(--still-gap))*var(--still-ratio))] select-none pointer-fine:rounded-2xl"
      >
        {isNear ? (
          <StillLayers
            key={attempt}
            path={still.path}
            description={description}
            previewSizes={previewSizes}
            isZoomed={isZoomed}
            onMeasure={setMeasured}
            onRetry={() => setAttempt((count) => count + 1)}
          />
        ) : null}
      </span>
    </li>
  );
}
