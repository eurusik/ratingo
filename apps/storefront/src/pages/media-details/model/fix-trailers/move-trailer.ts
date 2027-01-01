import type { TitleTrailers } from '@/shared/api';
import {
  moveBetweenLists,
  putBackInLists,
  type ListSwitch,
} from '../switched-list/move-between-lists';

export function moveTrailer(
  trailers: TitleTrailers,
  key: string,
  action: ListSwitch,
): TitleTrailers {
  return { ...trailers, ...moveBetweenLists(trailers, (trailer) => trailer.key === key, action) };
}

export function putTrailerBack(
  trailers: TitleTrailers,
  before: TitleTrailers,
  key: string,
): TitleTrailers {
  return { ...trailers, ...putBackInLists(trailers, before, (trailer) => trailer.key === key) };
}
