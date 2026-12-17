import { VISITOR_KIND, type VisitorKind } from '@ratingo/web-core/visitor';
import { classifyVisitor } from '@/shared/visitor';
import { CLIENT_KIND, type ClientKind } from './constants';

const CLIENT_KINDS: ReadonlySet<string> = new Set(Object.values(CLIENT_KIND));

const CLIENT_KIND_BY_VISITOR: Readonly<Record<VisitorKind, ClientKind>> = {
  [VISITOR_KIND.HUMAN]: CLIENT_KIND.HUMAN,
  [VISITOR_KIND.SEARCH]: CLIENT_KIND.BOT,
  [VISITOR_KIND.OTHER_BOT]: CLIENT_KIND.BOT,
  [VISITOR_KIND.AI_SEARCH]: CLIENT_KIND.AI_CRAWLER,
  [VISITOR_KIND.AI_TRAINING]: CLIENT_KIND.AI_CRAWLER,
};

export const isClientKind = (value: unknown): value is ClientKind =>
  typeof value === 'string' && CLIENT_KINDS.has(value);

export function classifyClientKind(userAgent: string | undefined): ClientKind {
  return CLIENT_KIND_BY_VISITOR[classifyVisitor(userAgent)];
}
