import { index, integer, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';

import { bytea } from './shared';

export const entityDocs = pgTable(
  'entity_docs',
  {
    kind: text('kind').notNull(),
    tmdbId: integer('tmdb_id').notNull(),
    schemaVersion: integer('schema_version').notNull(),
    body: bytea('body').notNull(),
    fetchedAt: timestamp('fetched_at').notNull(),
    lastSeenAt: timestamp('last_seen_at'),
  },
  (t) => [
    primaryKey({ name: 'entity_docs_pkey', columns: [t.kind, t.tmdbId] }),
    index('entity_docs_last_seen_at_idx').on(t.lastSeenAt),
  ],
);
