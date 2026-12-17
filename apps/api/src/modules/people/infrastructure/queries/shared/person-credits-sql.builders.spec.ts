import { type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import { MediaType } from '@/common/enums/media-type.enum';

import { CREDIT_GROUP } from '@/modules/people/domain/constants/credit-group';
import { PRE_RELEASE_CATALOG_STATUSES } from '@/modules/people/domain/constants/new-work.constants';
import { PERSON_CREDITS_SORT } from '@/modules/people/domain/constants/person-page.constants';
import { type PersonCreditsFilter } from '@/modules/people/domain/types/person-read.types';

import { buildPersonCreditsConditions } from './person-credits-conditions.builder';
import { buildOrderForCreditViews } from './person-credits-order.builder';
import { upcomingCreditCondition } from './upcoming-credit.condition';

const dialect = new PgDialect();
const TODAY = '2026-12-09';

const render = (sql: SQL) => dialect.sqlToQuery(sql);
const renderOrder = (sort: (typeof PERSON_CREDITS_SORT)[keyof typeof PERSON_CREDITS_SORT]) =>
  buildOrderForCreditViews(sort).map((part) => render(part).sql);

const filter = (overrides: Partial<PersonCreditsFilter> = {}): PersonCreditsFilter => ({
  group: CREDIT_GROUP.ACTING,
  upcoming: false,
  sort: PERSON_CREDITS_SORT.NEWEST,
  limit: 24,
  offset: 0,
  ...overrides,
});

describe('buildPersonCreditsConditions', () => {
  it('scopes by person and credit group only when no other filter is set', () => {
    const { sql, params } = render(buildPersonCreditsConditions('p1', filter(), TODAY));

    expect(sql).toContain('"person_credits"."person_id" = $1');
    expect(sql).toContain('= ANY("person_credits"."credit_groups")');
    expect(sql).not.toContain('release_date');
    expect(sql).not.toContain('media_type');
    expect(params).toEqual(['p1', CREDIT_GROUP.ACTING]);
  });

  it('adds the media type filter', () => {
    const { sql, params } = render(
      buildPersonCreditsConditions('p1', filter({ type: MediaType.SHOW }), TODAY),
    );

    expect(sql).toContain('"person_credits"."media_type" = $3');
    expect(params).toContain(MediaType.SHOW);
  });

  it.each([2010, 2015, 2019])('turns decade %i into the half-open range 2010..2020', (decade) => {
    const { sql, params } = render(buildPersonCreditsConditions('p1', filter({ decade }), TODAY));

    expect(sql).toContain('"person_credits"."release_date" >= $3');
    expect(sql).toContain('"person_credits"."release_date" < $4');
    expect(params).toEqual(['p1', CREDIT_GROUP.ACTING, '2010-01-01', '2020-01-01']);
  });

  it('adds the upcoming predicate with the given day', () => {
    const { sql, params } = render(
      buildPersonCreditsConditions('p1', filter({ upcoming: true }), TODAY),
    );

    expect(sql).toContain('"person_credits"."is_baseline" = false');
    expect(params).toContain(TODAY);
  });
});

describe('upcomingCreditCondition', () => {
  it('matches future dates, undated non-baseline credits and undated credits of pre-release catalog titles', () => {
    const { sql, params } = render(upcomingCreditCondition(TODAY));

    expect(sql).toBe(
      '("person_credits"."release_date" > $1 OR ("person_credits"."release_date" IS NULL AND ("person_credits"."is_baseline" = false OR coalesce("movies"."status", "shows"."status") in ($2, $3, $4, $5))))',
    );
    expect(params).toEqual([TODAY, ...PRE_RELEASE_CATALOG_STATUSES]);
  });
});

describe('buildOrderForCreditViews', () => {
  it.each([
    [PERSON_CREDITS_SORT.NEWEST, ['"person_credits"."release_date" desc']],
    [PERSON_CREDITS_SORT.OLDEST, ['"person_credits"."release_date" asc']],
    [
      PERSON_CREDITS_SORT.TOP,
      [
        '("media_items"."id" IS NULL)',
        '"media_stats"."quality_score" DESC NULLS LAST',
        '"person_credits"."vote_count" DESC NULLS LAST',
      ],
    ],
  ])('puts undated last, then %s, and ends with the credit key', (sort, primary) => {
    expect(renderOrder(sort)).toEqual([
      '("person_credits"."release_date" IS NULL)',
      ...primary,
      '"person_credits"."media_type" asc',
      '"person_credits"."title_tmdb_id" asc',
    ]);
  });
});
