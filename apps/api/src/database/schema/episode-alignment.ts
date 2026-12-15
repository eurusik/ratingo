import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

import { PAIR_METHODS, type PairMethodType } from '@/modules/shared/contracts';

import { episodes, shows } from './media';

const pairMethodList = sql.raw(PAIR_METHODS.map((method) => `'${method}'`).join(', '));

export const episodeTmdbPairs = pgTable(
  'episode_tmdb_pairs',
  {
    episodeId: uuid('episode_id')
      .references(() => episodes.id, { onDelete: 'cascade' })
      .notNull(),
    showId: uuid('show_id')
      .references(() => shows.id, { onDelete: 'cascade' })
      .notNull(),
    tmdbEpisodeId: integer('tmdb_episode_id').notNull(),
    tmdbSeason: integer('tmdb_season').notNull(),
    tmdbNumber: integer('tmdb_number').notNull(),
    part: integer('part').notNull().default(0),
    method: text('method').$type<PairMethodType>().notNull(),
    confidence: real('confidence').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.episodeId, t.tmdbEpisodeId] }),
    index('episode_tmdb_pairs_show_idx').on(t.showId),
    check('episode_tmdb_pairs_method_check', sql`${t.method} IN (${pairMethodList})`),
    check(
      'episode_tmdb_pairs_confidence_check',
      sql`${t.confidence} >= 0 AND ${t.confidence} <= 1`,
    ),
  ],
);

export const showEpisodeAlignments = pgTable(
  'show_episode_alignments',
  {
    showId: uuid('show_id')
      .primaryKey()
      .references(() => shows.id, { onDelete: 'cascade' }),
    oursFingerprint: text('ours_fingerprint').notNull(),
    tmdbFingerprints: jsonb('tmdb_fingerprints').$type<Record<string, string>>().notNull(),
    algorithmVersion: integer('algorithm_version').notNull(),
    aired: integer('aired').notNull(),
    paired: integer('paired').notNull(),
    alignedAt: timestamp('aligned_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    check(
      'show_episode_alignments_counts_check',
      sql`${t.paired} >= 0 AND ${t.paired} <= ${t.aired}`,
    ),
  ],
);
