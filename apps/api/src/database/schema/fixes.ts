import { sql, type SQL } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';

import { mediaItems } from './media';
import { jsonbText } from './shared';
import { users } from './users';

const ENTITY_KINDS = ['media', 'episode'] as const;
const OPERATIONS = ['set', 'add', 'remove'] as const;
const VALUE_ORIGINS = ['source', 'override'] as const;
const FIX_STATES = [
  'draft',
  'pending',
  'published',
  'rejected',
  'already_fixed',
  'reverted',
  'withdrawn',
  'closed',
] as const;
const REVIEW_MODES = ['pre', 'post', 'direct'] as const;
const OVERRIDE_STATES = ['active', 'released', 'detached', 'archived'] as const;
const SOURCE_CHANGE_RULES = ['keep_ours', 'yield'] as const;
const REVISION_ORIGINS = [
  'fix',
  'direct',
  'revert',
  'retract',
  'source_takeover',
  'relocate',
  'detach',
  'reattach',
] as const;
const CASE_KINDS = ['fix', 'report', 'appeal', 'source_change'] as const;
const CASE_STATUSES = ['open', 'closed'] as const;
const APPEAL_SUBJECTS = ['fix'] as const;
const APPEAL_STATES = ['open', 'granted', 'denied', 'withdrawn'] as const;
const REPORT_STATES = ['open', 'resolved', 'dismissed'] as const;
const GRANTED_ROLES = ['moderator', 'editor'] as const;
const ROLE_ACTIONS = ['granted', 'revoked'] as const;
const IMAGE_KINDS = ['poster', 'backdrop'] as const;
const IMAGE_ORIGINS = ['tmdb', 'upload'] as const;

interface StoredEpisodeAnchor {
  originalTitle: string | null;
  titleIsUnique: boolean;
  airDay: string | null;
  seasonSize: number;
}

interface TargetColumns {
  entityKind: AnyPgColumn;
  mediaItemId: AnyPgColumn;
  seasonNumber: AnyPgColumn;
  episodeNumber: AnyPgColumn;
}

const isOneOf = (column: AnyPgColumn, values: readonly string[]): SQL =>
  sql`${column} IN (${sql.raw(values.map((value) => `'${value}'`).join(', '))})`;

const isWholeTarget = (t: TargetColumns): SQL =>
  sql`${t.mediaItemId} IS NOT NULL AND ((${t.entityKind} = 'media' AND ${t.seasonNumber} IS NULL AND ${t.episodeNumber} IS NULL) OR (${t.entityKind} = 'episode' AND ${t.seasonNumber} IS NOT NULL AND ${t.episodeNumber} IS NOT NULL))`;

const targetColumns = () => ({
  entityKind: text('entity_kind', { enum: ENTITY_KINDS }).notNull(),
  mediaItemId: uuid('media_item_id').references(() => mediaItems.id, { onDelete: 'cascade' }),
  seasonNumber: integer('season_number'),
  episodeNumber: integer('episode_number'),
});

const fieldColumns = () => ({
  field: text('field').notNull(),
  itemKey: text('item_key').default('').notNull(),
  op: text('op', { enum: OPERATIONS }).notNull(),
});

const personColumn = (name: string) =>
  uuid(name).references(() => users.id, { onDelete: 'set null' });

const momentColumn = (name: string) => timestamp(name, { withTimezone: true });

export const catalogFixes = pgTable(
  'catalog_fixes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    submissionId: uuid('submission_id').notNull(),
    clientKey: uuid('client_key').notNull(),
    authorId: personColumn('author_id'),
    ...targetColumns(),
    targetKey: text('target_key').notNull(),
    anchor: jsonb('anchor').$type<StoredEpisodeAnchor>(),
    ...fieldColumns(),
    proposedValue: jsonbText('proposed_value'),
    baseValue: jsonbText('base_value'),
    baseOrigin: text('base_origin', { enum: VALUE_ORIGINS }).notNull(),
    evidenceUrl: text('evidence_url'),
    evidenceNote: text('evidence_note'),
    creditOptIn: boolean('credit_opt_in').default(false).notNull(),
    flags: text('flags').array().default([]).notNull(),
    state: text('state', { enum: FIX_STATES }).notNull(),
    reviewMode: text('review_mode', { enum: REVIEW_MODES }).notNull(),
    version: integer('version').default(1).notNull(),
    decisionSeq: integer('decision_seq').default(0).notNull(),
    decidedBy: personColumn('decided_by'),
    decidedAt: momentColumn('decided_at'),
    reasonCode: text('reason_code'),
    reasonNote: text('reason_note'),
    notifiedSeq: integer('notified_seq').default(0).notNull(),
    submittedAt: momentColumn('submitted_at'),
    createdAt: momentColumn('created_at').defaultNow().notNull(),
    updatedAt: momentColumn('updated_at').defaultNow().notNull(),
  },
  (t) => ({
    clientKeyUniq: uniqueIndex('catalog_fixes_client_key_uniq').on(
      t.authorId,
      t.clientKey,
      t.targetKey,
      t.field,
      t.itemKey,
    ),
    oneOpenPerAuthorUniq: uniqueIndex('catalog_fixes_one_open_per_author_uniq')
      .on(t.authorId, t.targetKey, t.field, t.itemKey)
      .where(sql`${t.state} IN ('draft', 'pending')`),
    authorIdx: index('catalog_fixes_author_idx').on(t.authorId, t.createdAt.desc()),
    submissionIdx: index('catalog_fixes_submission_idx').on(t.submissionId),
    mediaPendingIdx: index('catalog_fixes_media_pending_idx')
      .on(t.mediaItemId)
      .where(sql`${t.state} = 'pending'`),
    unnotifiedIdx: index('catalog_fixes_unnotified_idx')
      .on(t.decidedAt)
      .where(sql`${t.notifiedSeq} < ${t.decisionSeq}`),
    targetCheck: check('catalog_fixes_target_check', isWholeTarget(t)),
    opCheck: check('catalog_fixes_op_check', isOneOf(t.op, OPERATIONS)),
    baseOriginCheck: check('catalog_fixes_base_origin_check', isOneOf(t.baseOrigin, VALUE_ORIGINS)),
    stateCheck: check('catalog_fixes_state_check', isOneOf(t.state, FIX_STATES)),
    reviewModeCheck: check('catalog_fixes_review_mode_check', isOneOf(t.reviewMode, REVIEW_MODES)),
  }),
);

export const catalogOverrides = pgTable(
  'catalog_overrides',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ...targetColumns(),
    targetKey: text('target_key').notNull(),
    anchor: jsonb('anchor').$type<StoredEpisodeAnchor>(),
    ...fieldColumns(),
    value: jsonbText('value'),
    sourceValue: jsonbText('source_value'),
    sourceSeenAt: momentColumn('source_seen_at'),
    sourceChangedAt: momentColumn('source_changed_at'),
    onSourceChange: text('on_source_change', { enum: SOURCE_CHANGE_RULES }).notNull(),
    state: text('state', { enum: OVERRIDE_STATES }).notNull(),
    detachedAt: momentColumn('detached_at'),
    detachedReason: text('detached_reason'),
    headSeq: integer('head_seq').default(0).notNull(),
    creditUserId: personColumn('credit_user_id'),
    createdAt: momentColumn('created_at').defaultNow().notNull(),
    updatedAt: momentColumn('updated_at').defaultNow().notNull(),
  },
  (t) => ({
    placedUniq: uniqueIndex('catalog_overrides_placed_uniq')
      .on(t.targetKey, t.field, t.itemKey)
      .where(sql`${t.state} IN ('active', 'released')`),
    mediaIdx: index('catalog_overrides_media_idx')
      .on(t.mediaItemId)
      .where(sql`${t.state} IN ('active', 'released', 'detached')`),
    attentionIdx: index('catalog_overrides_attention_idx')
      .on(t.mediaItemId)
      .where(sql`${t.sourceChangedAt} IS NOT NULL OR ${t.state} = 'detached'`),
    targetCheck: check('catalog_overrides_target_check', isWholeTarget(t)),
    opCheck: check('catalog_overrides_op_check', isOneOf(t.op, OPERATIONS)),
    onSourceChangeCheck: check(
      'catalog_overrides_on_source_change_check',
      isOneOf(t.onSourceChange, SOURCE_CHANGE_RULES),
    ),
    stateCheck: check('catalog_overrides_state_check', isOneOf(t.state, OVERRIDE_STATES)),
    valueCheck: check(
      'catalog_overrides_value_check',
      sql`${t.op} <> 'set' OR (${t.state} IN ('active', 'detached')) = (${t.value} IS NOT NULL)`,
    ),
  }),
);

export const catalogRevisions = pgTable(
  'catalog_revisions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    overrideId: uuid('override_id')
      .references(() => catalogOverrides.id, { onDelete: 'cascade' })
      .notNull(),
    seq: integer('seq').notNull(),
    ...targetColumns(),
    ...fieldColumns(),
    valueBefore: jsonbText('value_before'),
    beforeOrigin: text('before_origin', { enum: VALUE_ORIGINS }).notNull(),
    valueAfter: jsonbText('value_after'),
    sourceValue: jsonbText('source_value'),
    origin: text('origin', { enum: REVISION_ORIGINS }).notNull(),
    fixId: uuid('fix_id').references(() => catalogFixes.id, { onDelete: 'set null' }),
    authorId: personColumn('author_id'),
    actorId: personColumn('actor_id'),
    reasonCode: text('reason_code'),
    reasonNote: text('reason_note'),
    restoresBeforeSeq: integer('restores_before_seq'),
    supersededBySeq: integer('superseded_by_seq'),
    reviewedBy: personColumn('reviewed_by'),
    reviewedAt: momentColumn('reviewed_at'),
    createdAt: momentColumn('created_at').defaultNow().notNull(),
  },
  (t) => ({
    overrideSeqUniq: uniqueIndex('catalog_revisions_override_seq_uniq').on(t.overrideId, t.seq),
    feedIdx: index('catalog_revisions_feed_idx').on(t.createdAt.desc(), t.id.desc()),
    titleIdx: index('catalog_revisions_title_idx').on(t.mediaItemId, t.createdAt, t.id),
    authorIdx: index('catalog_revisions_author_idx').on(t.authorId, t.createdAt.desc()),
    fixIdx: index('catalog_revisions_fix_idx').on(t.fixId),
    targetCheck: check('catalog_revisions_target_check', isWholeTarget(t)),
    opCheck: check('catalog_revisions_op_check', isOneOf(t.op, OPERATIONS)),
    beforeOriginCheck: check(
      'catalog_revisions_before_origin_check',
      isOneOf(t.beforeOrigin, VALUE_ORIGINS),
    ),
    originCheck: check('catalog_revisions_origin_check', isOneOf(t.origin, REVISION_ORIGINS)),
  }),
);

export const catalogImages = pgTable(
  'catalog_images',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    mediaItemId: uuid('media_item_id')
      .references(() => mediaItems.id, { onDelete: 'cascade' })
      .notNull(),
    kind: text('kind', { enum: IMAGE_KINDS }).notNull(),
    origin: text('origin', { enum: IMAGE_ORIGINS }).notNull(),
    path: text('path').notNull(),
    language: text('language'),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    contentHash: text('content_hash'),
    addedBy: personColumn('added_by'),
    readyAt: momentColumn('ready_at'),
    publishedAt: momentColumn('published_at'),
    touchedAt: momentColumn('touched_at').defaultNow().notNull(),
    removingAt: momentColumn('removing_at'),
    createdAt: momentColumn('created_at').defaultNow().notNull(),
  },
  (t) => ({
    pathUniq: uniqueIndex('catalog_images_path_uniq').on(t.mediaItemId, t.kind, t.path),
    hashUniq: uniqueIndex('catalog_images_hash_uniq')
      .on(t.mediaItemId, t.kind, t.contentHash)
      .where(sql`${t.contentHash} IS NOT NULL AND ${t.removingAt} IS NULL`),
    unusedIdx: index('catalog_images_unused_idx')
      .on(t.touchedAt)
      .where(sql`${t.publishedAt} IS NULL`),
    kindCheck: check('catalog_images_kind_check', isOneOf(t.kind, IMAGE_KINDS)),
    originCheck: check('catalog_images_origin_check', isOneOf(t.origin, IMAGE_ORIGINS)),
    uploadCheck: check(
      'catalog_images_upload_check',
      sql`(${t.origin} = 'upload') = (${t.contentHash} IS NOT NULL)`,
    ),
  }),
);

export const moderationCases = pgTable(
  'moderation_cases',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    kind: text('kind', { enum: CASE_KINDS }).notNull(),
    subjectId: uuid('subject_id').notNull(),
    mediaItemId: uuid('media_item_id').references(() => mediaItems.id, { onDelete: 'cascade' }),
    openedBy: personColumn('opened_by'),
    priority: integer('priority').default(0).notNull(),
    status: text('status', { enum: CASE_STATUSES }).notNull(),
    excludedModeratorId: personColumn('excluded_moderator_id'),
    claimedBy: personColumn('claimed_by'),
    claimedAt: momentColumn('claimed_at'),
    outcome: text('outcome'),
    closedBy: personColumn('closed_by'),
    openedAt: momentColumn('opened_at').defaultNow().notNull(),
    closedAt: momentColumn('closed_at'),
  },
  (t) => ({
    oneOpenUniq: uniqueIndex('moderation_cases_one_open_uniq')
      .on(t.kind, t.subjectId)
      .where(sql`${t.status} = 'open'`),
    queueIdx: index('moderation_cases_queue_idx')
      .on(t.priority.desc(), t.openedAt)
      .where(sql`${t.status} = 'open'`),
    kindCheck: check('moderation_cases_kind_check', isOneOf(t.kind, CASE_KINDS)),
    statusCheck: check('moderation_cases_status_check', isOneOf(t.status, CASE_STATUSES)),
  }),
);

export const moderationAppeals = pgTable(
  'moderation_appeals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    subjectKind: text('subject_kind', { enum: APPEAL_SUBJECTS }).notNull(),
    subjectId: uuid('subject_id').notNull(),
    decisionSeq: integer('decision_seq').notNull(),
    authorId: personColumn('author_id'),
    body: text('body').notNull(),
    evidenceUrl: text('evidence_url'),
    originalDeciderId: personColumn('original_decider_id'),
    state: text('state', { enum: APPEAL_STATES }).notNull(),
    decidedBy: personColumn('decided_by'),
    decidedAt: momentColumn('decided_at'),
    answerCode: text('answer_code'),
    answerNote: text('answer_note'),
    sameReviewer: boolean('same_reviewer').default(false).notNull(),
    createdAt: momentColumn('created_at').defaultNow().notNull(),
  },
  (t) => ({
    onceUniq: uniqueIndex('moderation_appeals_once_uniq').on(
      t.subjectKind,
      t.subjectId,
      t.decisionSeq,
    ),
    subjectKindCheck: check(
      'moderation_appeals_subject_kind_check',
      isOneOf(t.subjectKind, APPEAL_SUBJECTS),
    ),
    stateCheck: check('moderation_appeals_state_check', isOneOf(t.state, APPEAL_STATES)),
  }),
);

export const catalogReports = pgTable(
  'catalog_reports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clientKey: uuid('client_key').notNull(),
    authorId: personColumn('author_id'),
    mediaItemId: uuid('media_item_id')
      .references(() => mediaItems.id, { onDelete: 'cascade' })
      .notNull(),
    seasonNumber: integer('season_number'),
    episodeNumber: integer('episode_number'),
    body: text('body').notNull(),
    state: text('state', { enum: REPORT_STATES }).notNull(),
    topic: text('topic'),
    resolutionNote: text('resolution_note'),
    resolvedBy: personColumn('resolved_by'),
    resolvedAt: momentColumn('resolved_at'),
    notifiedAt: momentColumn('notified_at'),
    createdAt: momentColumn('created_at').defaultNow().notNull(),
  },
  (t) => ({
    clientKeyUniq: uniqueIndex('catalog_reports_client_key_uniq').on(t.authorId, t.clientKey),
    topicIdx: index('catalog_reports_topic_idx')
      .on(t.topic)
      .where(sql`${t.topic} IS NOT NULL`),
    stateCheck: check('catalog_reports_state_check', isOneOf(t.state, REPORT_STATES)),
  }),
);

export const moderationRoles = pgTable(
  'moderation_roles',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role', { enum: GRANTED_ROLES }).notNull(),
    grantedBy: personColumn('granted_by'),
    grantedAt: momentColumn('granted_at').defaultNow().notNull(),
    welcomeSeenAt: momentColumn('welcome_seen_at'),
  },
  (t) => ({
    roleCheck: check('moderation_roles_role_check', isOneOf(t.role, GRANTED_ROLES)),
  }),
);

export const moderationRoleEvents = pgTable(
  'moderation_role_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: personColumn('user_id'),
    actorId: personColumn('actor_id'),
    role: text('role', { enum: GRANTED_ROLES }).notNull(),
    action: text('action', { enum: ROLE_ACTIONS }).notNull(),
    createdAt: momentColumn('created_at').defaultNow().notNull(),
  },
  (t) => ({
    roleCheck: check('moderation_role_events_role_check', isOneOf(t.role, GRANTED_ROLES)),
    actionCheck: check('moderation_role_events_action_check', isOneOf(t.action, ROLE_ACTIONS)),
  }),
);
