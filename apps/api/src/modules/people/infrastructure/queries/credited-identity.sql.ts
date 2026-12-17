import { sql, type SQL } from 'drizzle-orm';

import * as schema from '@/database/schema';
import { MEDIA_CREDIT_KIND, type MediaCreditKind } from '@/modules/shared/contracts';

const { mediaItemCredits, mediaItems } = schema;

function shortCreditsOf(kind: MediaCreditKind): SQL {
  return sql`CASE WHEN jsonb_typeof(titles.credits -> ${kind}::text) = 'array'
    THEN titles.credits -> ${kind}::text ELSE '[]'::jsonb END`;
}

export function creditedIdentityOf(personTmdbId: SQL): SQL {
  return sql`(
    WITH titles AS (
      SELECT title.id, title.updated_at, title.credits
      FROM ${mediaItems} AS title
      WHERE title.deleted_at IS NULL
        AND title.id IN (
          SELECT credit.media_item_id FROM ${mediaItemCredits} AS credit
          WHERE credit.person_tmdb_id = ${personTmdbId}
        )
    ), entries AS (
      SELECT btrim(entry ->> 'name') AS name, NULLIF(entry ->> 'profilePath', '') AS profile_path,
        titles.updated_at, 0 AS source, titles.id AS title_id, entry_position AS position
      FROM titles,
        jsonb_array_elements(
          ${shortCreditsOf(MEDIA_CREDIT_KIND.CAST)} || ${shortCreditsOf(MEDIA_CREDIT_KIND.CREW)}
        ) WITH ORDINALITY AS short_credit(entry, entry_position)
      WHERE entry ->> 'tmdbId' = (${personTmdbId})::text
        AND NULLIF(btrim(entry ->> 'name'), '') IS NOT NULL
      UNION ALL
      SELECT btrim(credit.name), credit.profile_path, titles.updated_at, 1, titles.id, credit.position
      FROM ${mediaItemCredits} AS credit
      JOIN titles ON titles.id = credit.media_item_id
      WHERE credit.person_tmdb_id = ${personTmdbId}
        AND NULLIF(btrim(credit.name), '') IS NOT NULL
    )
    SELECT
      (SELECT name FROM entries
        ORDER BY updated_at DESC, source, title_id, position LIMIT 1) AS name,
      (SELECT profile_path FROM entries WHERE profile_path IS NOT NULL
        ORDER BY updated_at DESC, source, title_id, position LIMIT 1) AS profile_path
  )`;
}
