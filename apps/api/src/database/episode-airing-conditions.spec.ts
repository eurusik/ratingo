import { sql } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import { episodeAiredBy, episodeAiredByStoredTime } from './episode-airing-conditions';

const AS_OF = new Date('2026-12-25T09:35:00.000Z');
const render = (condition: Parameters<PgDialect['sqlToQuery']>[0]) =>
  new PgDialect().sqlToQuery(condition);

describe('episodeAiredBy', () => {
  it('opens exact instants by the clock and day-only dates for the whole Kyiv day', () => {
    const { sql: text, params } = render(episodeAiredBy(AS_OF));

    expect(text).toBe(
      '("episodes"."air_date" <= $1::timestamp OR ("episodes"."air_date_day_only" IS TRUE AND "episodes"."air_date" < $2::timestamp))',
    );
    expect(params).toEqual(['2026-12-25T09:35:00.000Z', '2026-12-25T22:00:00.000Z']);
  });

  it('reads the columns of an aliased table', () => {
    const { sql: text } = render(
      episodeAiredBy(AS_OF, { airDate: sql`e.air_date`, airDateDayOnly: sql`e.air_date_day_only` }),
    );

    expect(text).toBe(
      '(e.air_date <= $1::timestamp OR (e.air_date_day_only IS TRUE AND e.air_date < $2::timestamp))',
    );
  });
});

describe('episodeAiredByStoredTime', () => {
  it('applies the same rule to a time kept in a column', () => {
    const { sql: text, params } = render(episodeAiredByStoredTime(sql`viewing.watched_at`));

    expect(text).toBe(
      `("episodes"."air_date" <= viewing.watched_at AT TIME ZONE 'UTC' OR ("episodes"."air_date_day_only" IS TRUE AND "episodes"."air_date" < (date_trunc('day', viewing.watched_at AT TIME ZONE 'Europe/Kyiv') + interval '1 day') AT TIME ZONE 'Europe/Kyiv' AT TIME ZONE 'UTC'))`,
    );
    expect(params).toEqual([]);
  });
});
