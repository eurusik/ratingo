import { and, or, sql, type SQL } from 'drizzle-orm';

import { MediaType } from '@/common/enums/media-type.enum';
import * as schema from '@/database/schema';
import {
  MIN_TV_EPISODES_FOR_ROLE,
  UNCREDITED_CHARACTER_MARK,
} from '@/modules/people/domain/constants/credit-classification.constants';
import {
  CREDIT_GROUP,
  CREDIT_GROUP_VALUES,
  type CreditGroup,
} from '@/modules/people/domain/constants/credit-group';

function releasedCondition(today: string): SQL {
  const { releaseDate } = schema.personCredits;
  return sql`coalesce(${releaseDate}, (${schema.mediaItems.releaseDate})::date) <= ${today}::date`;
}

function notEpisodicCondition(): SQL {
  const { mediaType, episodeCount } = schema.personCredits;
  return sql`(${mediaType} <> ${MediaType.SHOW} or ${episodeCount} is null or ${episodeCount} >= ${MIN_TV_EPISODES_FOR_ROLE})`;
}

function creditedCondition(): SQL {
  const { character } = schema.personCredits;
  return sql`(${character} is null or strpos(lower(${character}), ${UNCREDITED_CHARACTER_MARK}) = 0)`;
}

export function countableCreditIn(group: CreditGroup, today: string): SQL {
  return and(
    sql`${group} = any(${schema.personCredits.creditGroups})`,
    releasedCondition(today),
    group === CREDIT_GROUP.CREATOR ? undefined : notEpisodicCondition(),
    group === CREDIT_GROUP.ACTING ? creditedCondition() : undefined,
  ) as SQL;
}

export function countableCreditInAnyGroup(today: string): SQL {
  return or(...CREDIT_GROUP_VALUES.map((group) => countableCreditIn(group, today))) as SQL;
}
