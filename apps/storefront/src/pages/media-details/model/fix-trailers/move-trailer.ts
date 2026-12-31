import type { ModeratedTrailer, TitleTrailers } from '@/shared/api';

export type TrailerSwitch = 'hide' | 'show';

function withTrailer(
  trailers: readonly ModeratedTrailer[],
  trailer: ModeratedTrailer,
): ModeratedTrailer[] {
  return [...trailers.filter(({ key }) => key !== trailer.key), trailer];
}

function withoutTrailer(trailers: readonly ModeratedTrailer[], key: string): ModeratedTrailer[] {
  return trailers.filter((trailer) => trailer.key !== key);
}

export function moveTrailer(
  trailers: TitleTrailers,
  key: string,
  action: TrailerSwitch,
): TitleTrailers {
  const { shown, hidden } = trailers;
  const trailer = [...shown, ...hidden].find((candidate) => candidate.key === key);
  if (!trailer) return trailers;
  return action === 'hide'
    ? { ...trailers, shown: withoutTrailer(shown, key), hidden: withTrailer(hidden, trailer) }
    : { ...trailers, shown: withTrailer(shown, trailer), hidden: withoutTrailer(hidden, key) };
}

export function putTrailerBack(
  trailers: TitleTrailers,
  before: TitleTrailers,
  key: string,
): TitleTrailers {
  const restore = (now: readonly ModeratedTrailer[], then: readonly ModeratedTrailer[]) => {
    const others = withoutTrailer(now, key);
    const place = then.findIndex((trailer) => trailer.key === key);
    return place === -1 ? others : [...others.slice(0, place), then[place], ...others.slice(place)];
  };
  return {
    ...trailers,
    shown: restore(trailers.shown, before.shown),
    hidden: restore(trailers.hidden, before.hidden),
  };
}
