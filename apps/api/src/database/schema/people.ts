import { relations, sql } from 'drizzle-orm';
import {
  pgTable,
  text,
  integer,
  doublePrecision,
  date,
  timestamp,
  boolean,
  jsonb,
  uniqueIndex,
  index,
  uuid,
} from 'drizzle-orm/pg-core';

import { mediaTypeEnum } from './media';
import { users } from './users';

export const people = pgTable(
  'people',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tmdbId: integer('tmdb_id').notNull().unique('people_tmdb_id_uniq'),
    imdbId: text('imdb_id'),
    name: text('name').notNull(),
    alsoKnownAs: text('also_known_as').array(),
    profilePath: text('profile_path'),
    knownForDepartment: text('known_for_department'),
    biography: text('biography'),
    biographyLanguage: text('biography_language'),
    biographySource: text('biography_source'),
    biographySourceUrl: text('biography_source_url'),
    birthday: date('birthday'),
    deathday: date('deathday'),
    placeOfBirth: text('place_of_birth'),
    gender: integer('gender'),
    popularity: doublePrecision('popularity'),
    isAdult: boolean('is_adult').default(false).notNull(),
    externalIds: jsonb('external_ids').$type<Record<string, string>>(),
    detailsSyncedAt: timestamp('details_synced_at'),
    creditsSyncedAt: timestamp('credits_synced_at'),
    baselineAt: timestamp('baseline_at'),
    tmdbGoneAt: timestamp('tmdb_gone_at'),
    syncFailCount: integer('sync_fail_count').default(0).notNull(),
    syncRetryAt: timestamp('sync_retry_at'),
    syncVersion: integer('sync_version').default(0).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => ({
    creditsSyncedIdx: index('people_credits_synced_at_idx')
      .on(t.creditsSyncedAt)
      .where(sql`${t.creditsSyncedAt} IS NOT NULL`),
  }),
);

export const personCredits = pgTable(
  'person_credits',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    personId: uuid('person_id')
      .references(() => people.id, { onDelete: 'cascade' })
      .notNull(),
    mediaType: mediaTypeEnum('media_type').notNull(),
    titleTmdbId: integer('title_tmdb_id').notNull(),
    creditGroups: text('credit_groups').array().notNull(),
    jobs: text('jobs').array(),
    character: text('character'),
    title: text('title').notNull(),
    originalTitle: text('original_title'),
    posterPath: text('poster_path'),
    releaseDate: date('release_date'),
    episodeCount: integer('episode_count'),
    billingOrder: integer('billing_order'),
    genreIds: integer('genre_ids').array(),
    voteCount: integer('vote_count'),
    voteAverage: doublePrecision('vote_average'),
    popularity: doublePrecision('popularity'),
    knownForRank: integer('known_for_rank'),
    isBaseline: boolean('is_baseline').default(false).notNull(),
    firstSeenAt: timestamp('first_seen_at').defaultNow().notNull(),
  },
  (t) => ({
    uniqPersonTitle: uniqueIndex('person_credits_person_title_uniq').on(
      t.personId,
      t.mediaType,
      t.titleTmdbId,
    ),
    personReleaseIdx: index('person_credits_person_release_idx').on(
      t.personId,
      t.releaseDate,
      t.id,
    ),
    titleIdx: index('person_credits_title_idx').on(t.mediaType, t.titleTmdbId),
  }),
);

export const userPersonFollows = pgTable(
  'user_person_follows',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    personId: uuid('person_id')
      .references(() => people.id, { onDelete: 'cascade' })
      .notNull(),
    notifyGroups: text('notify_groups').array(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => ({
    uniqUserPerson: uniqueIndex('user_person_follows_user_person_uniq').on(t.userId, t.personId),
    personIdx: index('user_person_follows_person_idx').on(t.personId),
  }),
);

export const personWorkEvents = pgTable(
  'person_work_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    personId: uuid('person_id')
      .references(() => people.id, { onDelete: 'cascade' })
      .notNull(),
    mediaType: mediaTypeEnum('media_type').notNull(),
    titleTmdbId: integer('title_tmdb_id').notNull(),
    kind: text('kind').notNull(),
    dedupeKey: text('dedupe_key').default('').notNull(),
    creditGroups: text('credit_groups').array(),
    jobs: text('jobs').array(),
    character: text('character'),
    title: text('title'),
    posterPath: text('poster_path'),
    releaseDate: date('release_date'),
    titleStatus: text('title_status'),
    occurredAt: timestamp('occurred_at').notNull(),
    notifiedAt: timestamp('notified_at'),
  },
  (t) => ({
    uniqEvent: uniqueIndex('person_work_events_event_uniq').on(
      t.personId,
      t.mediaType,
      t.titleTmdbId,
      t.kind,
      t.dedupeKey,
    ),
    occurredAtIdx: index('person_work_events_occurred_at_idx').on(t.occurredAt),
    unclaimedIdx: index('person_work_events_unclaimed_idx')
      .on(t.occurredAt)
      .where(sql`${t.kind} = 'announced' and ${t.notifiedAt} is null`),
    titleIdx: index('person_work_events_title_idx').on(t.mediaType, t.titleTmdbId),
  }),
);

export const peopleRelations = relations(people, ({ many }) => ({
  credits: many(personCredits),
  follows: many(userPersonFollows),
  workEvents: many(personWorkEvents),
}));

export const personCreditsRelations = relations(personCredits, ({ one }) => ({
  person: one(people, {
    fields: [personCredits.personId],
    references: [people.id],
  }),
}));

export const userPersonFollowsRelations = relations(userPersonFollows, ({ one }) => ({
  user: one(users, {
    fields: [userPersonFollows.userId],
    references: [users.id],
  }),
  person: one(people, {
    fields: [userPersonFollows.personId],
    references: [people.id],
  }),
}));

export const personWorkEventsRelations = relations(personWorkEvents, ({ one }) => ({
  person: one(people, {
    fields: [personWorkEvents.personId],
    references: [people.id],
  }),
}));
