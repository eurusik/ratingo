import { PgDialect } from 'drizzle-orm/pg-core';

import { MediaType } from '@/common/enums/media-type.enum';
import {
  MIN_TV_EPISODES_FOR_ROLE,
  UNCREDITED_CHARACTER_MARK,
} from '@/modules/people/domain/constants/credit-classification.constants';
import { CREDIT_GROUP } from '@/modules/people/domain/constants/credit-group';

import { countableCreditIn, countableCreditInAnyGroup } from './countable-credit.condition';

const TODAY = '2026-12-12';

const render = (condition: ReturnType<typeof countableCreditIn>) =>
  new PgDialect().sqlToQuery(condition);

const RELEASED =
  'coalesce("person_credits"."release_date", ("media_items"."release_date")::date) <= $';
const NOT_EPISODIC = '("person_credits"."media_type" <> $';
const CREDITED =
  '("person_credits"."character" is null or strpos(lower("person_credits"."character"), $';

describe('countableCreditIn', () => {
  it('keeps released, recurring and credited acting roles', () => {
    const { sql, params } = render(countableCreditIn(CREDIT_GROUP.ACTING, TODAY));

    expect(sql).toContain('= any("person_credits"."credit_groups")');
    expect(sql).toContain(RELEASED);
    expect(sql).toContain(NOT_EPISODIC);
    expect(sql).toContain(CREDITED);
    expect(params).toEqual(
      expect.arrayContaining([
        CREDIT_GROUP.ACTING,
        TODAY,
        MediaType.SHOW,
        MIN_TV_EPISODES_FOR_ROLE,
        UNCREDITED_CHARACTER_MARK,
      ]),
    );
  });

  it('applies the episode rule but not the uncredited rule to directing', () => {
    const { sql } = render(countableCreditIn(CREDIT_GROUP.DIRECTING, TODAY));

    expect(sql).toContain(NOT_EPISODIC);
    expect(sql).not.toContain(CREDITED);
  });

  it('only needs a release for the creator of a show', () => {
    const { sql } = render(countableCreditIn(CREDIT_GROUP.CREATOR, TODAY));

    expect(sql).toContain(RELEASED);
    expect(sql).not.toContain(NOT_EPISODIC);
    expect(sql).not.toContain(CREDITED);
  });
});

describe('countableCreditInAnyGroup', () => {
  it('counts a credit when any of its groups counts it', () => {
    const { sql, params } = render(countableCreditInAnyGroup(TODAY));

    expect(sql.split(RELEASED)).toHaveLength(5);
    expect(params).toEqual(
      expect.arrayContaining([
        CREDIT_GROUP.ACTING,
        CREDIT_GROUP.DIRECTING,
        CREDIT_GROUP.WRITING,
        CREDIT_GROUP.CREATOR,
      ]),
    );
  });
});
