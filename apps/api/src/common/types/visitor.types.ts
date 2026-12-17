import { VISITOR_KIND, type VisitorKind } from '@/common/enums/visitor-kind.enum';

export interface Visitor {
  kind: VisitorKind;
  clientIp: string | null;
}

export const UNKNOWN_VISITOR: Readonly<Visitor> = Object.freeze({
  kind: VISITOR_KIND.HUMAN,
  clientIp: null,
});
