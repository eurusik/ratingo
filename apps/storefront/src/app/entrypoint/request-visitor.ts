import { cache } from 'react';
import { headers } from 'next/headers';
import type { VisitorKind } from '@ratingo/web-core/visitor';
import { USER_AGENT_HEADER, classifyVisitor } from '@/shared/visitor';

export const getRequestVisitorKind = cache(async (): Promise<VisitorKind> => {
  const requestHeaders = await headers();
  return classifyVisitor(requestHeaders.get(USER_AGENT_HEADER));
});
