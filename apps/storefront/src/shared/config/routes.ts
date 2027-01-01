export type MediaKind = 'movie' | 'show';

const MEDIA_ROUTE_PREFIXES: Record<MediaKind, string> = {
  movie: '/movies',
  show: '/shows',
};

export function mediaRoute(type: MediaKind, slug: string): string {
  return `${MEDIA_ROUTE_PREFIXES[type]}/${encodeURIComponent(slug)}`;
}

export const SHOW_SEASON_PARAM = 'season';

export const SHOW_PICK_VALUE = 'pick';

export function showSeasonRoute(slug: string, season?: number): string {
  const showRoute = mediaRoute('show', slug);
  return season === undefined ? showRoute : `${showRoute}?${SHOW_SEASON_PARAM}=${season}`;
}

export function showPickRoute(slug: string): string {
  return `${mediaRoute('show', slug)}?${SHOW_SEASON_PARAM}=${SHOW_PICK_VALUE}`;
}

export function mediaReviewsRoute(type: MediaKind, slug: string): string {
  return `${mediaRoute(type, slug)}/reviews`;
}

const THREAD_PARAM = 'thread';
const REPLY_PARAM = 'reply';

export interface ReviewThreadLink {
  reviewId: string;
  replyId: string | null;
}

export function reviewThreadRoute(
  type: MediaKind,
  slug: string,
  { reviewId, replyId }: ReviewThreadLink,
): string {
  const hash = new URLSearchParams({ [THREAD_PARAM]: reviewId });
  if (replyId) hash.set(REPLY_PARAM, replyId);
  return `${mediaReviewsRoute(type, slug)}#${hash}`;
}

const THREAD_ID = /^[a-z\d-]+$/i;

function threadIdFrom(params: URLSearchParams, name: string): string | null {
  const id = params.get(name);
  return id && THREAD_ID.test(id) ? id : null;
}

export function parseReviewThreadHash(hash: string): ReviewThreadLink | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const reviewId = threadIdFrom(params, THREAD_PARAM);
  return reviewId ? { reviewId, replyId: threadIdFrom(params, REPLY_PARAM) } : null;
}

const NOTIFICATION_PARAM = 'notification';

export interface BannerLink {
  notificationIds: string[];
  hash: string;
}

export function parseBannerHash(hash: string): BannerLink | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const notificationIds = (params.get(NOTIFICATION_PARAM) ?? '')
    .split(',')
    .filter((id) => THREAD_ID.test(id));
  if (notificationIds.length === 0) return null;
  params.delete(NOTIFICATION_PARAM);
  const rest = params.toString();
  return { notificationIds, hash: rest ? `#${rest}` : '' };
}

export function mediaCastRoute(type: MediaKind, slug: string): string {
  return `${mediaRoute(type, slug)}/cast`;
}

export function mediaCrewRoute(type: MediaKind, slug: string): string {
  return `${mediaRoute(type, slug)}/crew`;
}

export function isMediaDetailsPath(pathname: string): boolean {
  return Object.values(MEDIA_ROUTE_PREFIXES).some((prefix) => pathname.startsWith(`${prefix}/`));
}

const PEOPLE_ROUTE = '/people';

const PERSON_PARAM = /^([1-9]\d*)(?:-(.*))?$/;

interface PersonParam {
  tmdbId: number;
  slug: string;
}

export function personRoute(tmdbId: number, slug: string): string {
  const param = slug ? `${tmdbId}-${slug}` : String(tmdbId);
  return `${PEOPLE_ROUTE}/${encodeURIComponent(param)}`;
}

export function isPersonPath(pathname: string): boolean {
  return pathname.startsWith(`${PEOPLE_ROUTE}/`);
}

export function parsePersonParam(param: string): PersonParam | null {
  const match = PERSON_PARAM.exec(param);
  if (!match) return null;
  const tmdbId = Number(match[1]);
  if (!Number.isSafeInteger(tmdbId)) return null;
  return { tmdbId, slug: match[2] ?? '' };
}

export function personIdOfPath(pathname: string): number | null {
  if (!isPersonPath(pathname)) return null;
  const [param] = pathname.slice(`${PEOPLE_ROUTE}/`.length).split('/');
  return parsePersonParam(param)?.tmdbId ?? null;
}

export const MY_ROUTE = '/my';

export const MY_LIST_PARAM = 'list';

export function myListRoute(list: string, defaultList: string): string {
  return list === defaultList ? MY_ROUTE : `${MY_ROUTE}?${MY_LIST_PARAM}=${list}`;
}

export const BROWSE_ROUTE = '/browse';
export const CALENDAR_ROUTE = '/calendar';
export const CALENDAR_TYPE_PARAM = 'type';
export const CALENDAR_MODE_PARAM = 'mode';
export const CALENDAR_PREMIERES_ROUTE = `${CALENDAR_ROUTE}?${CALENDAR_MODE_PARAM}=premieres`;
export const OFFLINE_ROUTE = '/~offline';
export const SETTINGS_ROUTE = '/settings';
export const PROFILE_SETTINGS_ROUTE = '/settings/profile';
export const SECURITY_SETTINGS_ROUTE = '/settings/security';
export const NOTIFICATION_SETTINGS_ROUTE = '/settings/notifications';
export const PRIVACY_SETTINGS_ROUTE = '/settings/privacy';
export const IMPORT_ROUTE = '/settings/import';
export const IMPORT_REVIEW_ROUTE = '/settings/import/review';
export const MY_STATS_ROUTE = `${MY_ROUTE}/stats`;

export const NOTIFICATIONS_ROUTE = '/notifications';
export const MODERATION_ROUTE = '/moderation';
export const MODERATION_TEAM_ROUTE = `${MODERATION_ROUTE}/team`;

export const CHANGES_SEARCH_PARAM = 'search';

export function moderationChangesRoute(search: string): string {
  return `${MODERATION_ROUTE}?${CHANGES_SEARCH_PARAM}=${encodeURIComponent(search)}`;
}

export function moderationChangeRoute(revisionId: string): string {
  return `${MODERATION_ROUTE}/changes/${encodeURIComponent(revisionId)}`;
}

export function titleChangesRoute(mediaItemId: string): string {
  return `${MODERATION_ROUTE}/titles/${encodeURIComponent(mediaItemId)}`;
}

export function isModerationPath(pathname: string): boolean {
  return pathname === MODERATION_ROUTE || pathname.startsWith(`${MODERATION_ROUTE}/`);
}

export const PUBLIC_PROFILE_ROUTE = '/u';

export function publicProfileRoute(username: string): string {
  return `${PUBLIC_PROFILE_ROUTE}/${encodeURIComponent(username)}`;
}

export function calendarRouteFor(type: 'show' | 'movie'): string {
  return type === 'show' ? CALENDAR_ROUTE : `${CALENDAR_ROUTE}?${CALENDAR_TYPE_PARAM}=${type}`;
}

export function isSettingsPath(pathname: string): boolean {
  return pathname === SETTINGS_ROUTE || pathname.startsWith(`${SETTINGS_ROUTE}/`);
}

export function isBrowsePath(pathname: string): boolean {
  return pathname === BROWSE_ROUTE || pathname.startsWith(`${BROWSE_ROUTE}/`);
}

export const EXTERNAL_LINKS = {
  github: 'https://github.com/eurusik/ratingo',
  author: 'https://eurusik.tech/',
} as const;
