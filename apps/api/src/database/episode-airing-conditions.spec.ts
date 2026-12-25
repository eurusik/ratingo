import { sql } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import { episodeAiredBy } from './episode-airing-conditions';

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
