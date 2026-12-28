import { VISITOR_KIND } from '@ratingo/web-core/visitor';
import { configureStorefrontApi, resolveTitleSlug } from '@/shared/api';
import { mediaRoute, type MediaKind } from '@/shared/config';
import { classifyVisitor } from '@/shared/visitor';

interface TitleAddress {
  kind: MediaKind;
  slug: string;
}

interface DocumentRequest {
  pathname: string;
  userAgent: string | null;
}

const TITLE_PATH = /^\/(movies|shows)\/([^/]+)$/;
const SECTION_KINDS: Readonly<Record<string, MediaKind>> = { movies: 'movie', shows: 'show' };

function titleAddressOf(pathname: string): TitleAddress | null {
  const [, section, encodedSlug] = TITLE_PATH.exec(pathname) ?? [];
  if (!section || !encodedSlug) return null;
  try {
    return { kind: SECTION_KINDS[section], slug: decodeURIComponent(encodedSlug) };
  } catch {
    return null;
  }
}

export async function renamedTitlePath({
  pathname,
  userAgent,
}: DocumentRequest): Promise<string | null> {
  if (classifyVisitor(userAgent) === VISITOR_KIND.HUMAN) return null;
  const address = titleAddressOf(pathname);
  if (!address) return null;

  configureStorefrontApi();
  try {
    const resolution = await resolveTitleSlug(address.kind, address.slug);
    if (resolution?.status !== 'ready' || resolution.slug === address.slug) return null;
    return mediaRoute(address.kind, resolution.slug);
  } catch (error) {
    console.error(`Title redirect: failed to resolve ${address.kind} ${address.slug}`, error);
    return null;
  }
}
