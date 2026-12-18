import { Inject, Injectable, Logger } from '@nestjs/common';

import { sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { firstOrUndefined } from '@/common/utils/array.utils';
import { withDbError } from '@/common/utils/db-error.utils';
import { creditedIdentityOf } from '@/database/credited-identity';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { type PersonStub } from '@/modules/people/domain/entities/person';

type CreditedIdentityRow = {
  name: string | null;
  profile_path: string | null;
};

@Injectable()
export class CreditedIdentityQuery {
  private readonly logger = new Logger(CreditedIdentityQuery.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async execute(personTmdbId: number): Promise<PersonStub | null> {
    const rows = await withDbError(
      'find credited identity of person',
      this.logger,
      () =>
        this.db.execute<CreditedIdentityRow>(
          sql`SELECT identity.name, identity.profile_path
            FROM ${creditedIdentityOf(sql`${personTmdbId}::int`)} AS identity`,
        ),
      { personTmdbId },
    );
    const row = firstOrUndefined(rows);
    return row?.name
      ? { tmdbId: personTmdbId, name: row.name, profilePath: row.profile_path }
      : null;
  }
}
