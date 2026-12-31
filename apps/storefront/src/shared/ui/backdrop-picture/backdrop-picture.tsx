'use client';

import { useCallback, useState } from 'react';
import { DESKTOP_MEDIA_QUERY, wideBackdropUrl } from '@/shared/config';

const BACKDROP_WIDTH = 1280;
const BACKDROP_HEIGHT = 720;

interface BackdropPictureProps {
  url: string;
  placeholderUrl?: string;
  className?: string;
  isPriority?: boolean;
}

export function BackdropPicture({
  url,
  placeholderUrl,
  className = '',
  isPriority = false,
}: BackdropPictureProps) {
  const [urlWithoutWide, setUrlWithoutWide] = useState<string>();
  const dropWide = () => setUrlWithoutWide(url);
  const dropWideIfFailedBeforeHydration = useCallback(
    (image: HTMLImageElement | null) => {
      if (image?.complete && image.naturalWidth === 0) setUrlWithoutWide(url);
    },
    [url],
  );

  return (
    <picture>
      {urlWithoutWide === url ? null : (
        <source media={DESKTOP_MEDIA_QUERY} srcSet={wideBackdropUrl(url)} />
      )}
      <img
        ref={dropWideIfFailedBeforeHydration}
        onError={dropWide}
        src={url}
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
