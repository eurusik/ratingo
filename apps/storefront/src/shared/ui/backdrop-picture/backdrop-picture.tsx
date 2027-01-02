'use client';

import { useCallback, useState } from 'react';
import { DESKTOP_MEDIA_QUERY, wideBackdropUrl } from '@/shared/config';

const BACKDROP_WIDTH = 1280;
const BACKDROP_HEIGHT = 720;

interface BackdropPictureProps {
  url: string;
  mobileUrl?: string;
  placeholderUrl?: string;
  className?: string;
  isPriority?: boolean;
}

export function BackdropPicture({
  url,
  mobileUrl,
  placeholderUrl,
  className = '',
  isPriority = false,
}: BackdropPictureProps) {
  const [brokenKey, setBrokenKey] = useState<string>();
  const pictureKey = `${url} ${mobileUrl ?? ''}`;
  const isBroken = brokenKey === pictureKey;
  const fallBack = () => setBrokenKey(pictureKey);
  const fallBackIfFailedBeforeHydration = useCallback(
    (image: HTMLImageElement | null) => {
      if (image?.complete && image.naturalWidth === 0) setBrokenKey(pictureKey);
    },
    [pictureKey],
  );

  return (
    <picture>
      {isBroken ? null : <source media={DESKTOP_MEDIA_QUERY} srcSet={wideBackdropUrl(url)} />}
      <img
        ref={fallBackIfFailedBeforeHydration}
        onError={fallBack}
        src={isBroken ? url : (mobileUrl ?? url)}
        alt=""
        width={BACKDROP_WIDTH}
        height={BACKDROP_HEIGHT}
        decoding="sync"
        fetchPriority={isPriority ? 'high' : 'auto'}
        style={
          placeholderUrl ? { backgroundImage: `url(${JSON.stringify(placeholderUrl)})` } : undefined
        }
        className={`absolute inset-0 size-full bg-cover object-cover ${className}`}
      />
    </picture>
  );
}
