import { Controller, Get, Header, Param, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import { PersonPageService } from '@/modules/people/application/services/person-page.service';

import { PersonCreditsQueryDto } from '../dto/person-credits-query.dto';
import { PersonParamsDto } from '../dto/person-params.dto';
import { PersonCreditsResponseDto, PersonPageResponseDto } from '../dto/person-response.dto';
import { toPersonCreditsResponseDto, toPersonPageResponseDto } from '../mappers/person-page.mapper';

const PERSON_CACHE_CONTROL = 'public, max-age=60, stale-while-revalidate=300';

@ApiTags('Public: People')
@Controller('people')
export class PeopleController {
  constructor(private readonly personPage: PersonPageService) {}

  @Get(':tmdbId')
  @Header('Cache-Control', PERSON_CACHE_CONTROL)
  @ApiOperation({
    summary: 'Person page',
    description:
      'Profile, coming up, known for, credit groups with counts, and the first 24 credits of the default group. Public and identical for every viewer.',
  })
  @ApiOkResponse({ type: PersonPageResponseDto })
  @ApiBadRequestResponse({ description: 'tmdbId is not a positive integer' })
  @ApiNotFoundResponse({ description: 'Person is not known to Ratingo' })
  async getPerson(@Param() params: PersonParamsDto): Promise<PersonPageResponseDto> {
    return toPersonPageResponseDto(await this.personPage.getPage(params.tmdbId));
  }

  @Get(':tmdbId/credits')
  @Header('Cache-Control', PERSON_CACHE_CONTROL)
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
  ): Promise<PersonCreditsResponseDto> {
    return toPersonCreditsResponseDto(await this.personPage.getCredits(params.tmdbId, query));
  }
}
