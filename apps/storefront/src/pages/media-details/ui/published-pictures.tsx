'use client';

import { usePublishedPicture } from '@/entities/fix';
import { MediaTypeIcon } from '@/entities/media';
import { DESKTOP_MEDIA_QUERY, tmdbSrcSet } from '@/shared/config';
import { SHARED_ART_TARGET } from '@/shared/lib';
import { ArrivingArt, DETAILS_HERO_ART, ReturningImage } from '@/shared/ui';
import type { HeroView } from '../model/hero-view';
import { HeroBackdrop } from './hero-backdrop';

const HERO_POSTER_WIDTHS = ['w185', 'w342', 'w500'] as const;

interface PublishedBackdropProps {
  mediaItemId: string;
  url?: string;
  largeUrl?: string;
}

export function PublishedBackdrop({ mediaItemId, url, largeUrl }: PublishedBackdropProps) {
  const pictureUrl = usePublishedPicture(mediaItemId, 'media.backdropPath', url);

  return <HeroBackdrop url={pictureUrl(url, 'w780')} largeUrl={pictureUrl(largeUrl, 'w1280')} />;
}

type HeroPosterProps = Pick<
  HeroView,
  'mediaItemId' | 'type' | 'posterUrl' | 'posterPlaceholderUrl'
>;

export function HeroPoster({
  mediaItemId,
  type,
  posterUrl,
  posterPlaceholderUrl,
}: HeroPosterProps) {
  const pictureUrl = usePublishedPicture(mediaItemId, 'media.posterPath', posterUrl);
  const url = pictureUrl(posterUrl, 'w500');
  const placeholderUrl = pictureUrl(posterPlaceholderUrl, 'w342');

  return (
    <span
      {...SHARED_ART_TARGET}
      style={
        placeholderUrl ? { backgroundImage: `url(${JSON.stringify(placeholderUrl)})` } : undefined
      }
      className={DETAILS_HERO_ART}
    >
      {url ? (
        <>
          <ArrivingArt />
          <ReturningImage
            src={url}
            srcSet={tmdbSrcSet(url, HERO_POSTER_WIDTHS)}
            alt=""
            fill
            unoptimized
            loading="eager"
            sizes={`${DESKTOP_MEDIA_QUERY} 240px, 80px`}
            className="object-cover"
          />
        </>
      ) : (
        <span className="flex size-full items-center justify-center text-muted">
          <MediaTypeIcon type={type} className="size-8" />
        </span>
      )}
    </span>
  );
}
