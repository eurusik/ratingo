'use client';

import { useMemo } from 'react';
import { announcedTitle, type Season } from '@/entities/episode';
import {
  hasPublishedValues,
  publishedValueOf,
  usePublishedValues,
  type PublishedValue,
  type PublishedValues,
} from '@/entities/fix';

function publishedEpisodeTitle(
  entry: PublishedValue | undefined,
  pageTitle: string | undefined,
): string | undefined {
  const isPageOutdated =
    entry !== undefined &&
    [...entry.replaced].some((replaced) => announcedTitle(replaced) === pageTitle);
  return isPageOutdated ? announcedTitle(entry.value) : pageTitle;
}

function withPublishedTitles(
  values: PublishedValues,
  mediaItemId: string,
  seasons: Season[],
): Season[] {
  if (!hasPublishedValues(values, mediaItemId)) return seasons;
  return seasons.map((season) => ({
    ...season,
    episodes: season.episodes.map((episode) => {
      const place = {
        mediaItemId,
        episode: { seasonNumber: episode.seasonNumber, episodeNumber: episode.number },
      };
      const entry = publishedValueOf(values, place, 'episode.title');
      const title = publishedEpisodeTitle(entry, episode.title);
      return title === episode.title ? episode : { ...episode, title };
    }),
  }));
}

export function useSeasonsWithPublishedTitles(
  mediaItemId: string,
  seasons: Season[] | undefined,
): Season[] | undefined {
  const values = usePublishedValues();
  return useMemo(
    () => seasons && withPublishedTitles(values, mediaItemId, seasons),
    [values, mediaItemId, seasons],
  );
}
