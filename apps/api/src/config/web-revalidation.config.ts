import { registerAs } from '@nestjs/config';

const ALLOWED_WEB_HOSTNAMES: ReadonlySet<string> = new Set([
  'ratingo.top',
  'www.ratingo.top',
  'dev.ratingo.top',
]);

const SAME_MACHINE_HOSTNAMES: ReadonlySet<string> = new Set(['127.0.0.1', 'localhost']);
const PRIVATE_NETWORK_SUFFIX = '.railway.internal';

export const WEB_REVALIDATE_PATH = '/api/revalidate';

function isAllowedOrigin({ protocol, hostname }: URL): boolean {
  if (SAME_MACHINE_HOSTNAMES.has(hostname)) return true;
  if (hostname.endsWith(PRIVATE_NETWORK_SUFFIX)) return true;
  return protocol === 'https:' && ALLOWED_WEB_HOSTNAMES.has(hostname);
}

export function resolveRevalidateUrl(rawOrigin: string | undefined): string | null {
  if (!rawOrigin) return null;
  try {
    const parsed = new URL(rawOrigin);
    if (!isAllowedOrigin(parsed)) return null;
    return `${parsed.origin}${WEB_REVALIDATE_PATH}`;
  } catch {
    return null;
  }
}

export function resolveRevalidationDisabledReason(
  origin: string | undefined,
  url: string | null,
  secret: string | null,
): string | null {
  if (origin && !url) return 'WEB_REVALIDATE_ORIGIN is not an allowed https origin';
  if (url && !secret) return 'WEB_REVALIDATE_ORIGIN is set but WEB_REVALIDATE_SECRET is not';
  if (secret && !origin) return 'WEB_REVALIDATE_SECRET is set but WEB_REVALIDATE_ORIGIN is not';
  return null;
}

export default registerAs('webRevalidation', () => {
  const origin = process.env.WEB_REVALIDATE_ORIGIN?.trim() || undefined;
  const secret = process.env.WEB_REVALIDATE_SECRET?.trim() || null;
  const url = resolveRevalidateUrl(origin);
  return { url, secret, disabledReason: resolveRevalidationDisabledReason(origin, url, secret) };
});
