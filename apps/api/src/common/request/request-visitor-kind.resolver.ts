import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { FastifyRequest } from 'fastify';

import { isVisitorKind, VISITOR_KIND, type VisitorKind } from '@/common/enums/visitor-kind.enum';
import {
  buildInternalRequestCheck,
  type InternalRequestCheck,
} from '@/common/request/internal-request';

export const VISITOR_KIND_HEADER = 'x-ratingo-visitor-kind';

@Injectable()
export class RequestVisitorKindResolver {
  private readonly isInternalRequest: InternalRequestCheck;

  constructor(config: ConfigService) {
    this.isInternalRequest = buildInternalRequestCheck(config.get<string>('INTERNAL_API_SECRET'));
  }

  resolve(request: FastifyRequest): VisitorKind {
    const claimed = request.headers[VISITOR_KIND_HEADER];
    if (!isVisitorKind(claimed) || !this.isInternalRequest(request)) {
      return VISITOR_KIND.HUMAN;
    }
    return claimed;
  }
}
