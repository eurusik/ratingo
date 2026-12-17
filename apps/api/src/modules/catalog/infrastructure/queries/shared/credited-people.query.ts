import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, asc, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import {
  type CreditedIdentity,
  idsNeedingCreditPhoto,
  rowlessPeople,
  type StoredCreditedPerson,
  type StoredPeople,
  withoutStubRows,
} from '@/modules/catalog/domain/utils/credited-person.utils';

import { CreditedPeopleStubShadow } from './credited-people-stub.shadow';

@Injectable()
export class CreditedPeopleQuery {
  private readonly logger = new Logger(CreditedPeopleQuery.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
    private readonly shadow: CreditedPeopleStubShadow,
  ) {}

  async fetch(
    members: readonly CreditedIdentity[],
    { namesFrom = [] }: { namesFrom?: readonly CreditedIdentity[] } = {},
  ): Promise<StoredPeople> {
    const distinctIds = [...new Set(members.map((member) => member.tmdbId))];
    if (distinctIds.length === 0) {
      return new Map();
    }
    const rows = await this.findPeople(distinctIds);
    const people = await this.withRowlessPeople(members, namesFrom, rows);
    this.shadow.compareInBackground(members, people, () =>
      this.withRowlessPeople(members, namesFrom, withoutStubRows(rows)),
    );
    return people;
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

  private async withRowlessPeople(
    members: readonly CreditedIdentity[],
    namesFrom: readonly CreditedIdentity[],
    stored: ReadonlyMap<number, StoredCreditedPerson>,
  ): Promise<StoredPeople> {
    const tmdbIds = idsNeedingCreditPhoto(members, stored);
    const borrowedPhotos = tmdbIds.length === 0 ? new Map() : await this.findCreditPhotos(tmdbIds);
    return rowlessPeople(namesFrom, stored, borrowedPhotos);
  }

  private async findCreditPhotos(tmdbIds: readonly number[]): Promise<Map<number, string>> {
    const { mediaItemCredits, mediaItems } = schema;
    const rows = await withDbError(
      'fetch credit photos of people without a row',
      this.logger,
      () =>
        this.db
          .selectDistinctOn([mediaItemCredits.personTmdbId], {
            tmdbId: mediaItemCredits.personTmdbId,
            profilePath: mediaItemCredits.profilePath,
          })
          .from(mediaItemCredits)
          .innerJoin(mediaItems, eq(mediaItems.id, mediaItemCredits.mediaItemId))
          .where(
            and(
              inArray(mediaItemCredits.personTmdbId, [...tmdbIds]),
              isNotNull(mediaItemCredits.profilePath),
              isNull(mediaItems.deletedAt),
            ),
          )
          .orderBy(
            asc(mediaItemCredits.personTmdbId),
            desc(mediaItems.updatedAt),
            asc(mediaItemCredits.mediaItemId),
          ),
      { people: tmdbIds.length },
    );
    return new Map(
      rows.flatMap(({ tmdbId, profilePath }) =>
        profilePath === null ? [] : [[tmdbId, profilePath] as const],
      ),
    );
  }
}
