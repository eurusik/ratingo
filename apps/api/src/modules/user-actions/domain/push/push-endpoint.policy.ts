const PUSH_HOSTS: readonly string[] = ['fcm.googleapis.com', 'web.push.apple.com'];

const PUSH_HOST_SUFFIXES: readonly string[] = [
  '.push.apple.com',
  '.push.services.mozilla.com',
  '.notify.windows.com',
];

const PLAIN_HOST = /^[a-z0-9.-]+$/;

function parseUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

export function isPushServiceEndpoint(endpoint: string): boolean {
  const url = parseUrl(endpoint);
  if (url?.protocol !== 'https:' || url.port || url.username || url.password) return false;
  if (url.href !== endpoint || !PLAIN_HOST.test(url.hostname)) return false;
  return (
    PUSH_HOSTS.includes(url.hostname) ||
    PUSH_HOST_SUFFIXES.some((suffix) => url.hostname.endsWith(suffix))
  );
}

export function isWebOrigin(value: string): boolean {
  const url = parseUrl(value);
  return url !== null && /^https?:$/.test(url.protocol) && url.origin === value;
}
