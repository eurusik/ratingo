'use client';

import { useCallback, useState, type ComponentProps } from 'react';
import { Avatar } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { initialOf } from '@/shared/lib';
import { ReturningImage } from '../returning-image/returning-image';

type AvatarRootProps = Omit<ComponentProps<typeof Avatar>, 'children' | 'ref'>;

interface ImageAvatarProps extends AvatarRootProps {
  name: string;
  src?: string | null;
  pixels: number;
  loading?: 'lazy' | 'eager';
  imageClassName?: string;
}

function isBroken(image: HTMLImageElement | null | undefined): boolean {
  return Boolean(image?.complete && image.naturalWidth === 0);
}

function isLoaded(image: HTMLImageElement | null | undefined): boolean {
  return Boolean(image?.complete && image.naturalWidth > 0);
}

export function ImageAvatar({
  name,
  src,
  pixels,
  loading = 'lazy',
  imageClassName,
  ...rootProps
}: ImageAvatarProps) {
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const shownSrc = src && src !== brokenSrc ? src : null;
  const markBroken = useCallback(() => setBrokenSrc(shownSrc), [shownSrc]);
  const markLoaded = useCallback(() => setLoadedSrc(shownSrc), [shownSrc]);
  const catchLoadBeforeHydration = useCallback(
    (root: HTMLSpanElement | null) => {
      const image = root?.querySelector('img');
      if (isBroken(image)) markBroken();
      else if (isLoaded(image)) markLoaded();
    },
    [markBroken, markLoaded],
  );

  return (
    <Avatar ref={catchLoadBeforeHydration} {...rootProps}>
      {shownSrc && shownSrc === loadedSrc ? null : (
        <Avatar.Fallback>{initialOf(name)}</Avatar.Fallback>
      )}
      {shownSrc ? (
        <ReturningImage
          src={shownSrc}
          alt=""
          width={pixels}
          height={pixels}
          unoptimized
          loading={loading}
          onError={markBroken}
          onLoad={markLoaded}
          className={cn('avatar__image object-cover', imageClassName)}
        />
      ) : null}
    </Avatar>
  );
}
