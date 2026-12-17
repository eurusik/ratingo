import { Controller, Get, Param, Query, Req, Res } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import { type FastifyReply, type FastifyRequest } from 'fastify';

import { type VisitorKind } from '@/common/enums/visitor-kind.enum';
import { RequestVisitorKindResolver } from '@/common/request/request-visitor-kind.resolver';
import { PersonPageService } from '@/modules/people/application/services/person-page.service';
import { isStoredPageOnlyVisitor } from '@/modules/people/domain/policies/person-refresh.policy';

import { PersonCreditsQueryDto } from '../dto/person-credits-query.dto';
import { PersonParamsDto } from '../dto/person-params.dto';
import { PersonCreditsResponseDto, PersonPageResponseDto } from '../dto/person-response.dto';
import {
  toPersonCreditsRequest,
  toPersonCreditsResponseDto,
  toPersonPageResponseDto,
} from '../mappers/person-page.mapper';

const PERSON_CACHE_CONTROL = 'public, max-age=60, stale-while-revalidate=300';
const STUB_CACHE_CONTROL = 'public, max-age=10';
const STORED_PAGE_ONLY_CACHE_CONTROL = 'private, no-store';

function personPageCacheControl(isStub: boolean, visitor: VisitorKind): string {
  if (isStoredPageOnlyVisitor(visitor)) {
    return STORED_PAGE_ONLY_CACHE_CONTROL;
  }
  return isStub ? STUB_CACHE_CONTROL : PERSON_CACHE_CONTROL;
}

@ApiTags('Public: People')
@Controller('people')
export class PeopleController {
  constructor(
    private readonly personPage: PersonPageService,
    private readonly visitors: RequestVisitorKindResolver,
  ) {}

  @Get(':tmdbId')
  @ApiOperation({
    summary: 'Person page',
    description:
      'Profile, coming up, known for, credit groups with counts, and the first 24 credits of the default group. Public and identical for every viewer.',
  })
  @ApiOkResponse({ type: PersonPageResponseDto })
  @ApiBadRequestResponse({ description: 'tmdbId is not a positive integer' })
  @ApiNotFoundResponse({ description: 'Person is not known to Ratingo' })
  async getPerson(
    @Param() params: PersonParamsDto,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<PersonPageResponseDto> {
    const visitor = this.visitors.resolve(request);
    const page = toPersonPageResponseDto(await this.personPage.getPage(params.tmdbId, visitor));
    reply.header('Cache-Control', personPageCacheControl(page.isStub, visitor));
    return page;
  }

  @Get(':tmdbId/credits')
  @ApiOperation({
    summary: 'Person credits',
    description:
      'One page of the filmography for a credit group. Undated credits come last and ties are broken by id, so paging is stable.',
  })
  @ApiOkResponse({ type: PersonCreditsResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid group, type, decade, sort, limit or offset' })
  @ApiNotFoundResponse({ description: 'Person is not known to Ratingo' })
  async getCredits(
    @Param() params: PersonParamsDto,
    @Query() query: PersonCreditsQueryDto,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<PersonCreditsResponseDto> {
    const result = await this.personPage.getCredits(params.tmdbId, toPersonCreditsRequest(query));
    reply.header('Cache-Control', result.isStub ? STUB_CACHE_CONTROL : PERSON_CACHE_CONTROL);
    return toPersonCreditsResponseDto(result, query);
  }
}
