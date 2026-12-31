interface Reviewed {
  reason: string;
}

export interface AllowedColumn extends Reviewed {
  table: string;
  column: string;
}

export interface AllowedTable extends Reviewed {
  table: string;
}

export interface AllowedFreeFormColumns extends Reviewed {
  table: string;
  columns: readonly string[];
}

export const ALLOWED_SENSITIVE_TABLE_NAMES: readonly AllowedTable[] = [
  {
    table: 'public.key_health_checks',
    reason: 'health of provider keys: status and quota only, the key itself is never stored',
  },
];

export const ALLOWED_SENSITIVE_COLUMNS: readonly AllowedColumn[] = [
  {
    table: 'public.entity_docs',
    column: 'body',
    reason:
      'gzip of TMDB display data for a person or title (biography, filmography), no user data',
  },
  {
    table: 'public.show_episode_alignments',
    column: 'ours_fingerprint',
    reason: 'hash of season, number and air day of TVMaze episodes, not a device fingerprint',
  },
  {
    table: 'public.show_episode_alignments',
    column: 'tmdb_fingerprints',
    reason: 'hashes of TMDB episode lists per season, not a device fingerprint',
  },
  {
    table: 'public.user_media_actions',
    column: 'reason_key',
    reason: 'verdict key such as trendingNow, not a credential',
  },
  {
    table: 'public.user_saved_items',
    column: 'reason_key',
    reason: 'verdict key such as trendingNow, not a credential',
  },
  {
    table: 'public.user_subscriptions',
    column: 'last_notified_episode_key',
    reason: 'episode label such as S2E5, not a credential',
  },
  {
    table: 'public.user_notifications',
    column: 'push_handled_at',
    reason: 'time a push was sent or skipped; device endpoints live in push_subscriptions',
  },
  {
    table: 'public.journal_posts',
    column: 'body',
    reason: 'text written by the owner and published on the site',
  },
  {
    table: 'public.journal_posts',
    column: 'body_html',
    reason: 'rendered text written by the owner and published on the site',
  },
  {
    table: 'public.provider_mappings',
    column: 'notes',
    reason: 'editorial note about a streaming provider mapping, written by the owner',
  },
  {
    table: 'public.people',
    column: 'birthday',
    reason: 'birth date of a public figure from TMDB, shown on the public person page',
  },
  {
    table: 'public.people',
    column: 'place_of_birth',
    reason: 'birthplace of a public figure from TMDB, shown on the public person page',
  },
  {
    table: 'public.person_work_events',
    column: 'dedupe_key',
    reason: 'event dedupe label written by the application, empty for announced work',
  },
  {
    table: 'public.catalog_fixes',
    column: 'target_key',
    reason: 'address of a title or an episode built from ids and numbers, not a credential',
  },
  {
    table: 'public.catalog_fixes',
    column: 'item_key',
    reason: 'id of one item in a list field, empty for single fields, not a credential',
  },
  {
    table: 'public.catalog_overrides',
    column: 'target_key',
    reason: 'address of a title or an episode built from ids and numbers, not a credential',
  },
  {
    table: 'public.catalog_overrides',
    column: 'item_key',
    reason: 'id of one item in a list field, empty for single fields, not a credential',
  },
  {
    table: 'public.catalog_revisions',
    column: 'item_key',
    reason: 'id of one item in a list field, empty for single fields, not a credential',
  },
  {
    table: 'public.catalog_images',
    column: 'content_hash',
    reason: 'hash of a poster or backdrop file shown on the site, not a credential',
  },
];

export const ALLOWED_FREE_FORM_COLUMNS: readonly AllowedFreeFormColumns[] = [
  {
    table: 'public.user_media_state',
    columns: ['progress'],
    reason: 'watch progress json written by the application; unvalidated, follow-up',
  },
  {
    table: 'public.user_media_actions',
    columns: ['action', 'context', 'reason_key'],
    reason: 'action names and client-supplied context keys; unvalidated client text, follow-up',
  },
  {
    table: 'public.user_saved_items',
    columns: ['reason_key'],
    reason: 'verdict key chosen from a fixed list in the application',
  },
  {
    table: 'public.user_subscriptions',
    columns: ['channel', 'last_notified_episode_key'],
    reason: 'notification channel and episode label set by the application',
  },
  {
    table: 'public.user_notifications',
    columns: ['payload'],
    reason: 'event payload built by the application: season, episode, dates',
  },
  {
    table: 'public.import_pending_items',
    columns: ['imdb_id', 'media_type', 'state'],
    reason:
      'ids and enumerated labels written by the importer; the free text (title, failure_reason) is closed',
  },
  {
    table: 'public.user_person_follows',
    columns: ['notify_groups'],
    reason: 'role names chosen from a fixed list: acting, directing, writing, creator',
  },
  {
    table: 'public.import_batches',
    columns: ['source'],
    reason: 'import source name chosen from a fixed list',
  },
  {
    table: 'public.reviews',
    columns: ['content'],
    reason:
      'public review text, at most 1000 characters; soft-deleted rows stay readable, follow-up',
  },
  {
    table: 'public.review_replies',
    columns: ['content'],
    reason:
      'public reply text, at most 1000 characters; soft-deleted rows stay readable, follow-up',
  },
  {
    table: 'public.journal_posts',
    columns: [
      'slug',
      'title',
      'body',
      'body_html',
      'excerpt',
      'featured_image_url',
      'context_id',
      'meta_title',
      'meta_description',
    ],
    reason: 'posts written by the owner and published on the site',
  },
  {
    table: 'public.catalog_fixes',
    columns: [
      'entity_kind',
      'target_key',
      'anchor',
      'field',
      'item_key',
      'op',
      'base_value',
      'base_origin',
      'flags',
      'state',
      'review_mode',
      'reason_code',
    ],
    reason:
      'address of the target, labels from fixed lists and the text that was on the site; the proposed text and all notes are closed',
  },
  {
    table: 'public.catalog_overrides',
    columns: [
      'entity_kind',
      'target_key',
      'anchor',
      'field',
      'item_key',
      'op',
      'value',
      'source_value',
      'on_source_change',
      'state',
      'detached_reason',
    ],
    reason:
      'address of the target, labels from fixed lists and texts that are or were published on the site',
  },
  {
    table: 'public.catalog_revisions',
    columns: [
      'entity_kind',
      'field',
      'item_key',
      'op',
      'value_before',
      'before_origin',
      'value_after',
      'source_value',
      'origin',
      'reason_code',
    ],
    reason:
      'log of texts published on the site and labels from fixed lists; the note of the moderator is closed',
  },
  {
    table: 'public.catalog_images',
    columns: ['kind', 'origin', 'path', 'language', 'content_hash'],
    reason:
      'labels from fixed lists, the language code, the path of a picture shown on the site and the hash of its file',
  },
  {
    table: 'public.catalog_reports',
    columns: ['state', 'topic'],
    reason: 'labels chosen by a moderator; the text of the viewer and the answer are closed',
  },
  {
    table: 'public.moderation_cases',
    columns: ['kind', 'status', 'outcome'],
    reason: 'labels from fixed lists set by the application',
  },
  {
    table: 'public.moderation_appeals',
    columns: ['subject_kind', 'state', 'answer_code'],
    reason: 'labels from fixed lists; the text of the viewer and the answer are closed',
  },
  {
    table: 'public.moderation_roles',
    columns: ['role'],
    reason: 'role name chosen from a fixed list: moderator, editor',
  },
  {
    table: 'public.moderation_role_events',
    columns: ['role', 'action'],
    reason: 'labels from fixed lists set by the application',
  },
];

export const ALLOWED_DEFINER_VIEWS: readonly AllowedTable[] = [];

export const ALLOWED_MATERIALIZED_VIEWS: readonly AllowedTable[] = [];

export const PRIVATE_TABLES: readonly string[] = [
  'public.refresh_tokens',
  'public.oauth_exchange_codes',
  'public.oauth_accounts',
  'public.push_subscriptions',
];

export const CLOSED_COLUMNS: readonly { table: string; columns: readonly string[] }[] = [
  {
    table: 'public.users',
    columns: ['email', 'username', 'password_hash', 'avatar_url', 'bio', 'location', 'website'],
  },
  { table: 'public.user_media_state', columns: ['notes'] },
  { table: 'public.user_media_actions', columns: ['payload'] },
  { table: 'public.review_replies', columns: ['reply_to_username'] },
  { table: 'public.review_reports', columns: ['details', 'moderator_notes'] },
  { table: 'public.job_failure_days', columns: ['last_message'] },
  { table: 'public.key_health_checks', columns: ['detail'] },
  { table: 'public.catalog_evaluation_runs', columns: ['promoted_by', 'error_sample'] },
  {
    table: 'public.import_pending_items',
    columns: ['title', 'search_title', 'failure_reason', 'notes', 'episodes'],
  },
  {
    table: 'public.catalog_fixes',
    columns: ['client_key', 'proposed_value', 'evidence_url', 'evidence_note', 'reason_note'],
  },
  { table: 'public.catalog_revisions', columns: ['reason_note'] },
  { table: 'public.catalog_reports', columns: ['client_key', 'body', 'resolution_note'] },
  { table: 'public.moderation_appeals', columns: ['body', 'evidence_url', 'answer_note'] },
];
