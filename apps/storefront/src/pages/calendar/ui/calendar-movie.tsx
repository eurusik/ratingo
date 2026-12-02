'use client';

import { memo } from 'react';
import { ExternalLink } from 'lucide-react';
import { SaveButton } from '@/features/save-to-library';
import type { CalendarMovie } from '@/shared/api';
import { mediaRoute } from '@/shared/config';
import { interpolate, useTranslation } from '@/shared/i18n';
import { capitalizeFirst } from '@/shared/lib';
import { MediaRow, RowStatus } from '@/shared/ui';
import { useCalendarContext } from './calendar-context';

export const CalendarMovieItem = memo(function CalendarMovieItem({
  movie,
}: {
  movie: CalendarMovie;
}) {
  const { dict } = useTranslation();
  const { now } = useCalendarContext();
  const isComingOut = Date.parse(movie.releaseDate) > now;
  const href = mediaRoute('movie', movie.slug);

  return (
    <li className="min-w-0">
      <MediaRow
        href={href}
        title={movie.title}
        identity={[dict.media.type.movie, movie.releaseDate.slice(0, 4)].join(' · ')}
        imageUrl={movie.poster?.small}
        status={<RowStatus>{capitalizeFirst(dict.release[movie.releaseDateKind])}</RowStatus>}
        action={
          isComingOut ? (
            <SaveButton
              media={{
                mediaItemId: movie.mediaItemId,
                title: movie.title,
                slug: movie.slug,
                type: 'movie',
              }}
            />
          ) : null
        }
        menu={{
          label: interpolate(dict.calendar.moreActions, { title: movie.title }),
          items: [{ id: 'open', label: dict.calendar.openMovie, icon: ExternalLink, href }],
        }}
      />
    </li>
  );
});
