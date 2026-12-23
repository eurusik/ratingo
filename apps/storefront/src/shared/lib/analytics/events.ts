export type AnalyticsMediaType = 'movie' | 'show';

export type HomeBlock =
  | 'home_hero'
  | 'home_top_picks'
  | 'home_top_ten'
  | 'home_episodes'
  | 'home_releases'
  | 'home_upcoming'
  | 'home_premieres';

export type SignInMethod = 'email' | 'google' | 'facebook';

export interface AnalyticsEvents {
  search: { results_count: number; filter: string };
  search_no_results: { search_term: string; filter: string };
  open_title: {
    origin: 'search' | 'person' | 'person_progress' | HomeBlock;
    media_type: AnalyticsMediaType;
    in_catalog: boolean;
    position?: number;
    list?: string;
    slot?: 'next' | 'start' | 'coming';
  };
  person_progress_view: {
    main_group: string;
    state: 'zero' | 'progress' | 'complete';
    ratio_bucket: '0' | '1-25' | '26-50' | '51-99' | '100';
  };
  title_import: {
    media_type: AnalyticsMediaType;
    result: 'ready' | 'not_found' | 'failed' | 'timeout' | 'unreachable';
  };
  auth_prompt: { intent: string };
  sign_up: { method: SignInMethod };
  login: { method: SignInMethod };
  logout: Record<string, never>;
  save_to_library: {
    action: 'save' | 'remove' | 'restore';
    list: string;
    media_type?: AnalyticsMediaType;
    origin?: HomeBlock;
  };
  rate_title: { rating: number | null; media_type?: AnalyticsMediaType };
  review_publish: {
    is_edit: boolean;
    has_spoiler: boolean;
    has_text: boolean;
    rating: number | null;
    media_type?: AnalyticsMediaType;
  };
  review_interaction: { action: 'react' | 'reply' | 'report' | 'delete' | 'mute' };
  episode_mark: { action: string; origin: 'sheet' | 'calendar' | 'library' };
  follow_person: { action: 'follow' | 'unfollow' | 'restore' | 'roles' };
  episode_reminder: { enabled: boolean };
  release_reminder: { enabled: boolean };
  premiere_reminder: { enabled: boolean };
  library_action: { action: string };
  browse_change: { category: string; change: 'filter' | 'sort' | 'pool' };
  calendar_change: {
    action: 'step' | 'this_week' | 'next_premiere' | 'next_episode' | 'mode' | 'type' | 'swipe';
    mode?: string;
    media_type?: AnalyticsMediaType;
  };
  home_rail_change: { section: string; list: string };
  calendar_open: { origin: 'home_upcoming' | 'home_episodes' | 'home_premieres' };
  share: { result: 'shared' | 'copied' | 'cancelled' | 'failed' };
  app_error: {
    kind: 'mutation' | 'query' | 'render' | 'not_found';
    area: string;
    status?: number;
    code?: string;
  };
  login_failed: { method: SignInMethod; reason: string; mode?: 'login' | 'sign_up' };
  onboarding: { step: 'shown' | 'start_show' | 'want_movie' | 'search' | 'import' };
  library_import: {
    stage: 'start' | 'success' | 'failed';
    origin?: string;
    items?: number;
  };
  notification_open: { type: string };
  push_device: {
    action: 'on' | 'off' | 'dismissed' | 'blocked' | 'offline' | 'failed';
    origin: 'settings' | 'center' | 'bell' | 'ask';
  };
  push_ask: { topic: string; answer: 'shown' | 'later' | 'steps' };
  undo: Record<string, never>;
  up_next_mark: { is_new: boolean; remaining: number; outcome: string };
  up_next_undo: Record<string, never>;
  up_next_open: { position: number };
  up_next_more: { remaining: number };
  pwa_install: Record<string, never>;
  web_vitals: { metric_name: string; value: number; metric_id: string; metric_rating: string };
}

export type AnalyticsEventName = keyof AnalyticsEvents;
