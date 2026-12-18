export const VISITOR_KIND_HEADER = 'x-ratingo-visitor-kind';

export const CLIENT_IP_HEADER = 'x-ratingo-client-ip';

export const VISITOR_KIND = {
  HUMAN: 'human',
  SEARCH: 'search',
  AI_SEARCH: 'ai_search',
  AI_TRAINING: 'ai_training',
  OTHER_BOT: 'other_bot',
} as const;

export type VisitorKind = (typeof VISITOR_KIND)[keyof typeof VISITOR_KIND];

export interface Visitor {
  kind: VisitorKind;
  clientIp: string | null;
}

const VISITOR_KINDS: ReadonlySet<string> = new Set(Object.values(VISITOR_KIND));

export const isVisitorKind = (value: unknown): value is VisitorKind =>
  typeof value === 'string' && VISITOR_KINDS.has(value);
