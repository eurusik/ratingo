import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, countDistinct, eq } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { distinctPeopleCount } from '@/modules/catalog/domain/utils/credit-counts.utils';
import { castCountWithFallback } from '@/modules/catalog/domain/utils/credit-fallback.utils';
import { type StoredPeople } from '@/modules/catalog/domain/utils/credited-person.utils';
import { type Credits, MEDIA_CREDIT_KIND } from '@/modules/shared/contracts';

import { CreditedPeopleQuery } from './credited-people.query';

export interface TitleCreditsSummary {
  people: StoredPeople;
  castCount: number;
}

@Injectable()
export class TitleCreditsSummaryQuery {
  private readonly logger = new Logger(TitleCreditsSummaryQuery.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
    private readonly creditedPeople: CreditedPeopleQuery,
  ) {}

  async fetch(mediaItemId: string, shortCredits: Credits | null): Promise<TitleCreditsSummary> {
    const shortCast = shortCredits?.cast ?? [];
    const shortCrew = shortCredits?.crew ?? [];
    const [storedCastCount, people] = await Promise.all([
      this.countStoredCast(mediaItemId),
      this.creditedPeople.fetch([...shortCast, ...shortCrew]),
    ]);
    return {
      people,
      castCount: castCountWithFallback(storedCastCount, distinctPeopleCount(shortCast)),
    };
  }

  private async countStoredCast(mediaItemId: string): Promise<number> {
    const [row] = await withDbError(
      'count stored cast',
      this.logger,
      () =>
        this.db
          .select({ people: countDistinct(schema.mediaItemCredits.personTmdbId) })
          .from(schema.mediaItemCredits)
          .where(
            and(
              eq(schema.mediaItemCredits.mediaItemId, mediaItemId),
              eq(schema.mediaItemCredits.kind, MEDIA_CREDIT_KIND.CAST),
            ),
          ),
      { mediaItemId },
    );
    return row.people;
  }
}
