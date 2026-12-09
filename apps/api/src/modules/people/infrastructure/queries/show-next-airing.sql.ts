import { and, eq, gt, sql, type SQL } from 'drizzle-orm';

import * as schema from '@/database/schema';
import { SPECIALS_SEASON_NUMBER } from '@/modules/shared/show-premiere';

const ISO_CALENDAR_DATE_FORMAT = 'YYYY-MM-DD';

const { episodes, seasons, shows } = schema;

export function nextAiringAfter(after: Date): SQL<string | null> {
  return sql<
    string | null
  >`to_char(least(${announcedNextAirDate(after)}, ${firstRegularEpisodeAfter(
    after,
  )}, ${firstRegularSeasonAfter(after)}), ${ISO_CALENDAR_DATE_FORMAT})`;
}

function announcedNextAirDate(after: Date): SQL {
  return sql`case when ${gt(shows.nextAirDate, after)} then ${shows.nextAirDate} end`;
}

function firstRegularEpisodeAfter(after: Date): SQL {
  return sql`(select min(${episodes.airDate}) from ${episodes} inner join ${seasons} on ${eq(
    seasons.id,
    episodes.seasonId,
  )} where ${and(
    eq(episodes.showId, shows.id),
    gt(seasons.number, SPECIALS_SEASON_NUMBER),
    gt(episodes.airDate, after),
  )})`;
}

function firstRegularSeasonAfter(after: Date): SQL {
  return sql`(select min(${seasons.airDate}) from ${seasons} where ${and(
    eq(seasons.showId, shows.id),
    gt(seasons.number, SPECIALS_SEASON_NUMBER),
    gt(seasons.airDate, after),
  )})`;
}
