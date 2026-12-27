import { sql, type SQL, type SQLWrapper } from 'drizzle-orm';

import { EPISODE_DAY_TIME_ZONE, startOfNextEpisodeDay } from '@/modules/shared/episode-airing';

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

export function episodeAiredByStoredTime(
  asOf: SQLWrapper,
  { airDate, airDateDayOnly }: EpisodeAirDateColumns = schema.episodes,
): SQL {
  const zone = sql.raw(`'${EPISODE_DAY_TIME_ZONE}'`);
  const nextDay = sql`(date_trunc('day', ${asOf} AT TIME ZONE ${zone}) + interval '1 day') AT TIME ZONE ${zone}`;
  return sql`(${airDate} <= ${asOf} AT TIME ZONE 'UTC' OR (${airDateDayOnly} IS TRUE AND ${airDate} < ${nextDay} AT TIME ZONE 'UTC'))`;
}
