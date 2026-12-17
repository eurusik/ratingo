import { cache } from 'react';
import { headers } from 'next/headers';
import type { Visitor } from '@ratingo/web-core/visitor';
import { USER_AGENT_HEADER, classifyVisitor, clientIpOf } from '@/shared/visitor';

export const getRequestVisitor = cache(async (): Promise<Visitor> => {
  const requestHeaders = await headers();
  return {
    kind: classifyVisitor(requestHeaders.get(USER_AGENT_HEADER)),
    clientIp: clientIpOf(requestHeaders),
  };
});
