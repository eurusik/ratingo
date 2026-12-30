import type { ModeratedTrailer, MovieDetails } from '@/shared/api';

type Video = NonNullable<MovieDetails['videos']>[number];

export interface Trailer {
  key: string;
  title: string;
  language: string;
}

const TRAILER_LIMIT = 6;
const TRAILER_TYPES = new Set<Video['type']>(['Trailer', 'Teaser']);

export function toTrailer({ key, name, language }: Video | ModeratedTrailer): Trailer {
  return { key, title: name.trim(), language };
}

export function toTrailers(videos: Video[], primary?: Video | null): Trailer[] {
  const youtube = [primary, ...videos].filter(
    (video): video is Video =>
      video != null && video.site === 'YouTube' && TRAILER_TYPES.has(video.type),
  );
  const unique = new Map(youtube.map((video) => [video.key, toTrailer(video)]));
  return [...unique.values()].slice(0, TRAILER_LIMIT);
}
