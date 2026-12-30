import { FixField } from '../constants/fix.constants';
import { FixValueProblem, InvalidFixValueError } from '../errors/fix.errors';

export const YOUTUBE_KEY = /^[\w-]{11}$/;

const SHORT_HOST = 'youtu.be';
const VIDEO_HOSTS: readonly string[] = [
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
];
const WEB_PROTOCOLS: readonly string[] = ['http:', 'https:'];
const PLAYER_PATHS: readonly string[] = ['shorts', 'embed', 'live', 'v'];
const WATCH_PATH = 'watch';
const HAS_PROTOCOL = /^[a-z][a-z\d+.-]*:/i;

export function parseYoutubeLink(link: string): string {
  const url = toWebAddress(link.trim());
  const isShort = url?.hostname === SHORT_HOST;
  if (!url || (!isShort && !VIDEO_HOSTS.includes(url.hostname))) {
    throw new InvalidFixValueError(FixField.MEDIA_VIDEOS, FixValueProblem.NOT_YOUTUBE_LINK);
  }
  const key = isShort ? listSteps(url).at(0) : findKeyOnSite(url);
  if (!isYoutubeKey(key)) {
    throw new InvalidFixValueError(FixField.MEDIA_VIDEOS, FixValueProblem.NO_VIDEO_IN_LINK);
  }
  return key;
}

function isYoutubeKey(key: string | null | undefined): key is string {
  return YOUTUBE_KEY.test(key ?? '');
}

function toWebAddress(link: string): URL | null {
  const address = HAS_PROTOCOL.test(link) ? link : `https://${link}`;
  if (!URL.canParse(address)) return null;
  const url = new URL(address);
  return WEB_PROTOCOLS.includes(url.protocol) ? url : null;
}

function findKeyOnSite(url: URL): string | null | undefined {
  const [page, key] = listSteps(url);
  if (page === WATCH_PATH) return url.searchParams.get('v');
  return PLAYER_PATHS.includes(page) ? key : null;
}

function listSteps({ pathname }: URL): string[] {
  return pathname.split('/').filter((step) => step !== '');
}
