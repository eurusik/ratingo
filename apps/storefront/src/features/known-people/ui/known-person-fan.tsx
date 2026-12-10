'use client';

import { tmdbPosterUrl } from '@/shared/config';
import { MiniPosterFan, type MiniPoster, type MiniPosterFanSize } from '@/shared/ui';
import { useKnownPeopleScope } from './known-people-scope';

const STAGGER_MS = 40;
const MAX_STAGGERED = 12;

interface KnownPersonFanProps {
  tmdbId: number;
  size: MiniPosterFanSize;
  order: number;
}

export function KnownPersonFan({ tmdbId, size, order }: KnownPersonFanProps) {
  const { people, isEntering } = useKnownPeopleScope();
  const person = people.get(tmdbId);
  if (!person) return null;

  const posters = person.titles.flatMap((title): MiniPoster[] => {
    const src = tmdbPosterUrl(title.posterPath, 'w92');
    return src ? [{ key: `${title.type}:${title.slug}`, src }] : [];
  });

  return (
    <MiniPosterFan
      posters={posters}
      size={size}
      isEntering={isEntering}
      enterDelayMs={Math.min(order, MAX_STAGGERED) * STAGGER_MS}
    />
  );
}
