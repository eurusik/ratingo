import { Inject, Injectable, Logger } from '@nestjs/common';

import { inArray } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';

interface StoredPerson {
  name: string;
  profilePath: string | null;
}

export type StoredPeople = ReadonlyMap<number, StoredPerson>;

@Injectable()
export class CreditedPeopleQuery {
  private readonly logger = new Logger(CreditedPeopleQuery.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async fetch(tmdbIds: readonly number[]): Promise<StoredPeople> {
    const distinctIds = [...new Set(tmdbIds)];
    if (distinctIds.length === 0) {
      return new Map();
    }
    const rows = await withDbError(
      'fetch credited people',
      this.logger,
      () =>
        this.db
          .select({
            tmdbId: schema.people.tmdbId,
            name: schema.people.name,
            profilePath: schema.people.profilePath,
          })
          .from(schema.people)
          .where(inArray(schema.people.tmdbId, distinctIds)),
      { people: distinctIds.length },
    );
    return new Map(rows.map(({ tmdbId, name, profilePath }) => [tmdbId, { name, profilePath }]));
  }
}
