import { and, eq, gt, gte, sql, type SQL } from 'drizzle-orm';

import * as schema from '@/database/schema';
import { SPECIALS_SEASON_NUMBER } from '@/modules/shared/show-premiere';

const ISO_CALENDAR_DATE_FORMAT = 'YYYY-MM-DD';

const { episodes, seasons, shows } = schema;

export function nextAiringFrom(from: Date): SQL<string | null> {
  return sql<string | null>`to_char(least(${announcedNextAirDate(from)}, ${firstRegularEpisodeFrom(
    from,
  )}, ${firstRegularSeasonFrom(from)}), ${ISO_CALENDAR_DATE_FORMAT})`;
}

function announcedNextAirDate(from: Date): SQL {
  return sql`case when ${gte(shows.nextAirDate, from)} then ${shows.nextAirDate} end`;
}

function firstRegularEpisodeFrom(from: Date): SQL {
  return sql`(select min(${episodes.airDate}) from ${episodes} inner join ${seasons} on ${eq(
    seasons.id,
    episodes.seasonId,
  )} where ${and(
    eq(episodes.showId, shows.id),
    gt(seasons.number, SPECIALS_SEASON_NUMBER),
    gte(episodes.airDate, from),
  )})`;
}

function firstRegularSeasonFrom(from: Date): SQL {
  return sql`(select min(${seasons.airDate}) from ${seasons} where ${and(
    eq(seasons.showId, shows.id),
    gt(seasons.number, SPECIALS_SEASON_NUMBER),
    gte(seasons.airDate, from),
  )})`;
}
