import { isIP } from 'node:net';

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { FastifyRequest } from 'fastify';

import { isVisitorKind, VISITOR_KIND, type VisitorKind } from '@/common/enums/visitor-kind.enum';
import {
  buildInternalRequestCheck,
  type InternalRequestCheck,
} from '@/common/request/internal-request';
import { UNKNOWN_VISITOR, type Visitor } from '@/common/types/visitor.types';

export const VISITOR_KIND_HEADER = 'x-ratingo-visitor-kind';
export const CLIENT_IP_HEADER = 'x-ratingo-client-ip';

const kindOf = (claimed: unknown): VisitorKind =>
  isVisitorKind(claimed) ? claimed : VISITOR_KIND.HUMAN;

const clientIpOf = (claimed: unknown): string | null =>
  typeof claimed === 'string' && isIP(claimed) !== 0 ? claimed : null;

@Injectable()
export class RequestVisitorResolver {
  private readonly isInternalRequest: InternalRequestCheck;

  constructor(config: ConfigService) {
    this.isInternalRequest = buildInternalRequestCheck(config.get<string>('INTERNAL_API_SECRET'));
  }

  resolve(request: FastifyRequest): Visitor {
    if (!this.isInternalRequest(request)) {
      return UNKNOWN_VISITOR;
    }
    return {
      kind: kindOf(request.headers[VISITOR_KIND_HEADER]),
      clientIp: clientIpOf(request.headers[CLIENT_IP_HEADER]),
    };
  }
}
