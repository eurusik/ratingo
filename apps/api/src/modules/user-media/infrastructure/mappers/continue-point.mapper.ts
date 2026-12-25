import { episodeAiredFrom } from '@/modules/shared/episode-airing';
import { type ContinuePoint } from '@/modules/user-media/domain/repositories/user-media-state.repository.interface';

export type ContinuePointRow = Omit<ContinuePoint, 'airedFrom'> & {
  airDateDayOnly: boolean | null;
};

export function toContinuePoint(row: ContinuePointRow | null | undefined): ContinuePoint | null {
  if (!row) return null;
  const { airDateDayOnly, ...point } = row;
  const airDate = point.airDate ? new Date(point.airDate) : null;
  const airedFrom = episodeAiredFrom({ airDate, airDateDayOnly });
  return { ...point, airedFrom: airedFrom?.toISOString() ?? null };
}
