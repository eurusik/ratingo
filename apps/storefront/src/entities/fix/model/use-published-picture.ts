'use client';

import type { PictureFixField } from '@/shared/api';
import { tmdbImageUrl, tmdbPathOf, type TmdbImageWidth } from '@/shared/config';
import { usePublishedValue } from './published-values';

type PictureUrlAt = (pageUrl: string | undefined, width: TmdbImageWidth) => string | undefined;

export function usePublishedPicture(
  mediaItemId: string,
  field: PictureFixField,
  pageUrl: string | undefined,
): PictureUrlAt {
  const pagePath = tmdbPathOf(pageUrl);
  const path = usePublishedValue({ mediaItemId }, field, pagePath);

  return (url, width) => {
    if (path === pagePath) return url;
    return path && tmdbImageUrl(path, width);
  };
}
