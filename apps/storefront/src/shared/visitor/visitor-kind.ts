import { VISITOR_KIND, type VisitorKind } from '@ratingo/web-core/visitor';
import {
  AI_SEARCH_USER_AGENT_MARKERS,
  AI_TRAINING_USER_AGENT_MARKERS,
  BROWSER_USER_AGENT_PREFIXES,
  GENERIC_BOT_USER_AGENT_PATTERN,
  LINK_PREVIEW_USER_AGENT_MARKERS,
  OTHER_BOT_USER_AGENT_MARKERS,
  PHONE_BRANDS_ENDING_IN_BOT,
  SEARCH_ENGINE_USER_AGENT_MARKERS,
  USER_AGENT_MAX_LENGTH,
} from './constants';

const MARKER_GROUPS_MOST_SPECIFIC_FIRST: ReadonlyArray<readonly [VisitorKind, readonly string[]]> =
  [
    [VISITOR_KIND.AI_SEARCH, AI_SEARCH_USER_AGENT_MARKERS],
    [VISITOR_KIND.AI_TRAINING, AI_TRAINING_USER_AGENT_MARKERS],
    [VISITOR_KIND.SEARCH, SEARCH_ENGINE_USER_AGENT_MARKERS],
    [VISITOR_KIND.SEARCH, LINK_PREVIEW_USER_AGENT_MARKERS],
    [VISITOR_KIND.OTHER_BOT, OTHER_BOT_USER_AGENT_MARKERS],
  ];

const STORED_PAGE_ONLY_KINDS: ReadonlySet<VisitorKind> = new Set([
  VISITOR_KIND.AI_TRAINING,
  VISITOR_KIND.OTHER_BOT,
]);

function findMarkedKind(userAgent: string): VisitorKind | undefined {
  return MARKER_GROUPS_MOST_SPECIFIC_FIRST.find(([, markers]) =>
    markers.some((marker) => userAgent.includes(marker)),
  )?.[0];
}

const withoutPhoneBrands = (userAgent: string): string =>
  PHONE_BRANDS_ENDING_IN_BOT.reduce((rest, brand) => rest.split(brand).join(''), userAgent);

const namesItselfABot = (userAgent: string): boolean =>
  GENERIC_BOT_USER_AGENT_PATTERN.test(withoutPhoneBrands(userAgent));

const looksLikeBrowser = (userAgent: string): boolean =>
  BROWSER_USER_AGENT_PREFIXES.some((prefix) => userAgent.startsWith(prefix)) &&
  !namesItselfABot(userAgent);

const normalize = (userAgent: string | null | undefined): string =>
  (userAgent ?? '').trim().slice(0, USER_AGENT_MAX_LENGTH).toLowerCase();

export function classifyVisitor(userAgent: string | null | undefined): VisitorKind {
  const normalized = normalize(userAgent);
  return (
    findMarkedKind(normalized) ??
    (looksLikeBrowser(normalized) ? VISITOR_KIND.HUMAN : VISITOR_KIND.OTHER_BOT)
  );
}

export function hasCrawlerMarker(userAgent: string): boolean {
  const normalized = normalize(userAgent);
  return (
    findMarkedKind(normalized) !== undefined || namesItselfABot(normalized)
  );
}

export const servesStoredPageOnly = (kind: VisitorKind): boolean =>
  STORED_PAGE_ONLY_KINDS.has(kind);
