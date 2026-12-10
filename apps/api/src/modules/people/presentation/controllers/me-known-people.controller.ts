import { Controller, Get, Header, Param, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import { CurrentUser, JwtAuthGuard } from '@/modules/auth/public';
import { KnownPeopleService } from '@/modules/people/application/services/known-people.service';

import { KnownPeopleParamsDto, KnownPeopleResponseDto } from '../dto/known-people.dto';
import { toKnownPeopleResponseDto } from '../mappers/known-people.mapper';

@ApiTags('Me: People')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('me/titles')
export class MeKnownPeopleController {
  constructor(private readonly knownPeople: KnownPeopleService) {}

  @Get(':mediaItemId/known-people')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'People of a title who are also in titles of the viewer library (auth: Bearer)',
  })
  @ApiOkResponse({ type: KnownPeopleResponseDto })
  @ApiNotFoundResponse({ description: 'Title not found, deleted or not ready' })
  async list(
    @CurrentUser() user: { id: string },
    @Param() params: KnownPeopleParamsDto,
  ): Promise<KnownPeopleResponseDto> {
    const people = await this.knownPeople.findForTitle(user.id, params.mediaItemId);
    return toKnownPeopleResponseDto(people);
  }
}
