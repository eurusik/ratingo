import { Inject, Injectable, Logger } from '@nestjs/common';

import { count, eq, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { distinctPeopleCount } from '@/modules/catalog/domain/utils/credit-counts.utils';
import { castCountWithFallback } from '@/modules/catalog/domain/utils/credit-fallback.utils';
import { type Credits, MEDIA_CREDIT_KIND } from '@/modules/shared/contracts';

import { CreditedPeopleQuery, type StoredPeople } from './credited-people.query';

export interface TitleCreditsSummary {
  people: StoredPeople;
  castCount: number;
  fullCreditsStored: boolean;
}

interface StoredCreditsCount {
  castPeople: number;
  rows: number;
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
    const [stored, people] = await Promise.all([
      this.countStoredCredits(mediaItemId),
      this.creditedPeople.fetch([...shortCast, ...shortCrew].map((member) => member.tmdbId)),
    ]);
    return {
      people,
      castCount: castCountWithFallback(stored.castPeople, distinctPeopleCount(shortCast)),
      fullCreditsStored: stored.rows > 0,
    };
  }

  private async countStoredCredits(mediaItemId: string): Promise<StoredCreditsCount> {
    const { mediaItemCredits } = schema;
    const [row] = await withDbError(
      'count stored credits',
      this.logger,
      () =>
        this.db
          .select({
            castPeople:
              sql<number>`count(distinct ${mediaItemCredits.personTmdbId}) filter (where ${mediaItemCredits.kind} = ${MEDIA_CREDIT_KIND.CAST})`.mapWith(
                Number,
              ),
            rows: count(),
          })
          .from(mediaItemCredits)
          .where(eq(mediaItemCredits.mediaItemId, mediaItemId)),
      { mediaItemId },
    );
    return row;
  }
}
