import { Inject, Injectable, Logger } from '@nestjs/common';

import { sql, type SQL } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import {
  KNOWN_MATCH_ROW_LIMIT,
  KNOWN_PEOPLE_LIBRARY_STATES,
} from '@/modules/people/domain/constants/known-people.constants';
import { type KnownTitleMatch } from '@/modules/people/domain/entities/known-people';
import { MEDIA_CREDIT_KIND, type MediaCreditKind } from '@/modules/shared/contracts';

import { toKnownTitleMatch, type KnownTitleMatchRow } from '../mappers/known-people.mapper';

const { mediaItemCredits, mediaItems, people, userMediaState } = schema;

const { CAST, CREW } = MEDIA_CREDIT_KIND;

function sqlValueList(values: readonly string[]): SQL {
  return sql.join(
    values.map((value) => sql`${value}`),
    sql`, `,
  );
}

function creditArrayOf(kind: MediaCreditKind): SQL {
  return sql`CASE WHEN jsonb_typeof(mi.credits -> ${kind}::text) = 'array'
    THEN mi.credits -> ${kind}::text ELSE '[]'::jsonb END`;
}

function titleShortCredits(mediaItemId: string, kind: MediaCreditKind): SQL {
  return sql`
    SELECT (entry ->> 'tmdbId')::int, ${kind}::text
    FROM ${mediaItems} AS mi, jsonb_array_elements(${creditArrayOf(kind)}) AS entry
    WHERE mi.id = ${mediaItemId}
  `;
}

function libraryShortCredits(kind: MediaCreditKind): SQL {
  return sql`
    SELECT entry FROM jsonb_array_elements(${creditArrayOf(kind)}) AS entry
    WHERE NOT EXISTS (
      SELECT 1 FROM ${mediaItemCredits} AS full_row
      WHERE full_row.media_item_id = mi.id AND full_row.kind = ${kind}
    )
  `;
}

@Injectable()
export class KnownPeopleQuery {
  private readonly logger = new Logger(KnownPeopleQuery.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async execute(userId: string, mediaItemId: string): Promise<KnownTitleMatch[]> {
    const rows = await withDbError(
      'find known people of title',
      this.logger,
      () =>
        this.db.transaction(async (tx) => {
          await tx.execute(sql`SET LOCAL jit = off`);
          return tx.execute<KnownTitleMatchRow>(sql`
          WITH title_people AS (
            SELECT person_tmdb_id, kind
            FROM ${mediaItemCredits}
            WHERE media_item_id = ${mediaItemId}
            UNION
            ${titleShortCredits(mediaItemId, CAST)}
            UNION
            ${titleShortCredits(mediaItemId, CREW)}
          ),
          people_ids AS (
            SELECT
              person_tmdb_id,
              bool_or(kind = ${CAST}) AS in_cast,
              bool_or(kind = ${CREW}) AS in_crew
            FROM title_people
            WHERE person_tmdb_id IS NOT NULL
            GROUP BY person_tmdb_id
          ),
          library AS (
            SELECT
              ums.media_item_id,
              ums.updated_at AS activity_at,
              mi.type,
              mi.slug,
              mi.title,
              mi.poster_path
            FROM ${userMediaState} AS ums
            JOIN ${mediaItems} AS mi ON mi.id = ums.media_item_id
            WHERE ums.user_id = ${userId}
              AND ums.state IN (${sqlValueList(KNOWN_PEOPLE_LIBRARY_STATES)})
              AND ums.media_item_id <> ${mediaItemId}
              AND mi.deleted_at IS NULL
              AND mi.ingestion_status = ${IngestionStatus.READY}
          ),
          full_hits AS (
            SELECT credit.person_tmdb_id, credit.media_item_id
            FROM ${mediaItemCredits} AS credit
            JOIN people_ids USING (person_tmdb_id)
            JOIN library USING (media_item_id)
          ),
          short_hits AS (
            SELECT (short_entry.entry ->> 'tmdbId')::int AS person_tmdb_id, library.media_item_id
            FROM library
            JOIN ${mediaItems} AS mi ON mi.id = library.media_item_id
            CROSS JOIN LATERAL (
              ${libraryShortCredits(CAST)}
              UNION ALL
              ${libraryShortCredits(CREW)}
            ) AS short_entry
            WHERE (short_entry.entry ->> 'tmdbId')::int IN (SELECT person_tmdb_id FROM people_ids)
          ),
          hits AS (
            SELECT person_tmdb_id, media_item_id FROM full_hits
            UNION
            SELECT person_tmdb_id, media_item_id FROM short_hits
            LIMIT ${KNOWN_MATCH_ROW_LIMIT}
          )
          SELECT
            hits.person_tmdb_id,
            people_ids.in_cast,
            people_ids.in_crew,
            library.media_item_id,
            library.type,
            library.slug,
            library.title,
            library.poster_path,
            to_char(library.activity_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS activity_at
          FROM hits
          JOIN people_ids USING (person_tmdb_id)
          JOIN library USING (media_item_id)
          WHERE NOT EXISTS (
            SELECT 1 FROM ${people} AS person
            WHERE person.tmdb_id = hits.person_tmdb_id AND person.is_adult
          )
          ORDER BY library.activity_at DESC, library.media_item_id, hits.person_tmdb_id
        `);
        }),
      { mediaItemId },
    );
    return rows.map(toKnownTitleMatch);
  }
}
