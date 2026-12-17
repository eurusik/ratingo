import { Inject, Injectable, Logger } from '@nestjs/common';

import { inArray, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { creditedIdentityOf } from '@/database/credited-identity';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import {
  type CreditedIdentity,
  type CreditedPersonIdentity,
  idsWithoutRow,
  type StoredCreditedPerson,
  type StoredPeople,
  stubIdsOf,
  withIdentities,
  withoutStubsDescribedBy,
} from '@/modules/catalog/domain/utils/credited-person.utils';

import { CreditedPeopleStubShadow } from './credited-people-stub.shadow';

interface CreditedIdentityRow extends Record<string, unknown> {
  tmdb_id: number;
  name: string | null;
  profile_path: string | null;
}

@Injectable()
export class CreditedPeopleQuery {
  private readonly logger = new Logger(CreditedPeopleQuery.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
    private readonly shadow: CreditedPeopleStubShadow,
  ) {}

  async fetch(members: readonly CreditedIdentity[]): Promise<StoredPeople> {
    const distinctIds = [...new Set(members.map((member) => member.tmdbId))];
    if (distinctIds.length === 0) {
      return new Map();
    }
    const rows = await this.findPeople(distinctIds);
    const identities = await this.findIdentities(idsWithoutRow(members, rows));
    const people = withIdentities(rows, identities);
    this.shadow.compareInBackground(members, people, () =>
      this.withoutStubsCleanupWouldDelete(rows, identities),
    );
    return people;
  }

  private async withoutStubsCleanupWouldDelete(
    rows: StoredPeople,
    identities: ReadonlyMap<number, CreditedPersonIdentity>,
  ): Promise<StoredPeople> {
    const stubIdentities = await this.findIdentities(stubIdsOf(rows));
    return withIdentities(
      withoutStubsDescribedBy(rows, stubIdentities),
      new Map([...identities, ...stubIdentities]),
    );
  }

  private async findPeople(tmdbIds: readonly number[]): Promise<Map<number, StoredCreditedPerson>> {
    const rows = await withDbError(
      'fetch credited people',
      this.logger,
      () =>
        this.db
          .select({
            tmdbId: schema.people.tmdbId,
            name: schema.people.name,
            profilePath: schema.people.profilePath,
            isStub: sql<boolean>`${schema.people.detailsSyncedAt} is null`,
          })
          .from(schema.people)
          .where(inArray(schema.people.tmdbId, [...tmdbIds])),
      { people: tmdbIds.length },
    );
    return new Map(rows.map(({ tmdbId, ...person }) => [tmdbId, person]));
  }

  private async findIdentities(
    tmdbIds: readonly number[],
  ): Promise<Map<number, CreditedPersonIdentity>> {
    if (tmdbIds.length === 0) {
      return new Map();
    }
    const ids = sql.join(
      tmdbIds.map((tmdbId) => sql`${tmdbId}`),
      sql`, `,
    );
    const rows = await withDbError(
      'fetch identities of credited people without a row',
      this.logger,
      () =>
        this.db.execute<CreditedIdentityRow>(
          sql`SELECT person.tmdb_id, identity.name, identity.profile_path
            FROM unnest(ARRAY[${ids}]::int[]) AS person(tmdb_id),
              LATERAL ${creditedIdentityOf(sql`person.tmdb_id`)} AS identity`,
        ),
      { people: tmdbIds.length },
    );
    return new Map(
      [...rows].map((row) => [row.tmdb_id, { name: row.name, profilePath: row.profile_path }]),
    );
  }
}
