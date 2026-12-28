'use client';

import type { ReactNode } from 'react';
import type { MediaType } from '@/shared/api';
import { mediaRoute } from '@/shared/config';
import { SHARED_ART_SOURCE } from '@/shared/lib';
import { interpolate, useTranslation } from '@/shared/i18n';
import { ForwardLink } from '@/shared/ui';
import { formatReleaseBadge, formatReleaseDate } from '../model/release-label';
import { MediaPoster } from './media-poster';

export interface ReleaseNote {
  text: string;
  tone: 'muted' | 'accent';
}

const NOTE_TONE_CLASS: Record<ReleaseNote['tone'], string> = {
  muted: 'text-muted',
  accent: 'text-accent',
};

export interface ReleaseTileMedia {
  mediaItemId: string;
  title: string;
  slug: string;
  type: MediaType;
}

type ReleaseTileTitle = Pick<ReleaseTileMedia, 'title' | 'type'> & { slug: string | null };

const TILE_BODY = 'flex flex-col gap-1.5 text-foreground no-underline md:gap-2';

interface ReleaseTileProps {
  media: ReleaseTileTitle;
  posterUrl?: string;
  date?: string;
  dateLabel: string;
  note?: ReleaseNote;
  actions?: ReactNode;
  onOpen?: () => void;
}

export function ReleaseTile({
  media,
  posterUrl,
  date,
  dateLabel,
  note,
  actions,
  onOpen,
}: ReleaseTileProps) {
  const { locale } = useTranslation();
  const body = (
    <>
      <span {...SHARED_ART_SOURCE} className="relative">
        <MediaPoster type={media.type} posterUrl={posterUrl} size="rank" />
        {date ? (
          <time
            aria-hidden
            dateTime={date.slice(0, 10)}
            className="absolute start-1.5 bottom-1.5 rounded-lg poster-glass px-1.5 py-0.5 text-xs font-extrabold tabular-nums"
          >
            {formatReleaseBadge(locale, date)}
          </time>
        ) : null}
      </span>
      <span className="line-clamp-2 min-h-[2lh] text-[13px] leading-tight font-semibold break-words md:text-sm">
        {media.title}
      </span>
      {date ? (
        <span className="sr-only">
          {interpolate(dateLabel, { date: formatReleaseDate(locale, date) })}
        </span>
      ) : null}
      {note ? (
        <span className={`truncate text-xs ${NOTE_TONE_CLASS[note.tone]}`}>{note.text}</span>
      ) : null}
    </>
  );

  return (
    <div className="relative w-24 md:w-full">
      {media.slug ? (
        <ForwardLink
          href={mediaRoute(media.type, media.slug)}
          arrivingTitle={media.title}
          onClick={onOpen}
          className={`${TILE_BODY} transition-opacity hover:opacity-85 active:opacity-70`}
        >
          {body}
        </ForwardLink>
      ) : (
        <div className={TILE_BODY}>{body}</div>
      )}
      {actions ? <div className="absolute end-1 top-1 z-10">{actions}</div> : null}
    </div>
  );
}
