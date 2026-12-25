import { sql, type SQL, type SQLWrapper } from 'drizzle-orm';

import { startOfNextEpisodeDay } from '@/modules/shared/episode-airing';

import * as schema from './schema';

interface EpisodeAirDateColumns {
  airDate: SQLWrapper;
  airDateDayOnly: SQLWrapper;
}

function utcTimestamp(instant: Date): SQL {
  return sql`${instant.toISOString()}::timestamp`;
}

export function episodeAiredBy(
  asOf: Date,
  { airDate, airDateDayOnly }: EpisodeAirDateColumns = schema.episodes,
): SQL {
  return sql`(${airDate} <= ${utcTimestamp(asOf)} OR (${airDateDayOnly} IS TRUE AND ${airDate} < ${utcTimestamp(startOfNextEpisodeDay(asOf))}))`;
}
