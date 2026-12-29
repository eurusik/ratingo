import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import { CurrentUser } from '@/modules/auth/public';
import { TeamService } from '@/modules/fixes/application/services/team.service';

import {
  AddModeratorRequestDto,
  CandidatesQueryDto,
  RoleHistoryDto,
  TeamCandidatesDto,
  TeamDto,
} from '../dto';
import { ModeratorJwtGuard } from '../guards/moderator-jwt.guard';
import { TeamManagerJwtGuard } from '../guards/team-manager-jwt.guard';

const ADMIN_ONLY = {
  description: 'MODERATION_ACCESS_REQUIRED when the person is not an admin (any more)',
};

@ApiTags('Moderation')
@ApiBearerAuth()
@Controller('moderation/team')
export class TeamController {
  constructor(private readonly team: TeamService) {}

  @Get()
  @UseGuards(ModeratorJwtGuard)
  @ApiOperation({ summary: 'Admins and moderators' })
  @ApiOkResponse({ type: TeamDto })
  @ApiForbiddenResponse({
    description: 'MODERATION_ACCESS_REQUIRED when the person is not a moderator (any more)',
  })
  async list(): Promise<TeamDto> {
    return { members: await this.team.list() };
  }

  @Get('candidates')
  @UseGuards(TeamManagerJwtGuard)
  @ApiOperation({ summary: 'Find a person by name to let them moderate' })
  @ApiOkResponse({ type: TeamCandidatesDto })
  @ApiForbiddenResponse(ADMIN_ONLY)
  async searchCandidates(@Query() { name }: CandidatesQueryDto): Promise<TeamCandidatesDto> {
    return { people: await this.team.searchCandidates(name) };
  }

  @Get('history')
  @UseGuards(TeamManagerJwtGuard)
  @ApiOperation({ summary: 'Who gave and took the role of a moderator' })
  @ApiOkResponse({ type: RoleHistoryDto })
  @ApiForbiddenResponse(ADMIN_ONLY)
  async listHistory(): Promise<RoleHistoryDto> {
    return { events: await this.team.listRoleEvents() };
  }

  @Post('moderators')
  @UseGuards(TeamManagerJwtGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Let a person moderate',
    description:
      'The person gets a notification. A repeated request changes nothing. Answers with the whole team.',
  })
  @ApiOkResponse({ type: TeamDto })
  @ApiForbiddenResponse(ADMIN_ONLY)
  @ApiNotFoundResponse({ description: 'No such user' })
  @ApiConflictResponse({ description: 'This person is an admin' })
  async addModerator(
    @Body() { userId }: AddModeratorRequestDto,
    @CurrentUser() user: { id: string },
  ): Promise<TeamDto> {
    return { members: await this.team.addModerator(userId, user.id) };
  }

  @Delete('moderators/:userId')
  @UseGuards(TeamManagerJwtGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Take the role of a moderator away',
    description: 'Works at once, also for people who are signed in. Their changes stay.',
  })
  @ApiNoContentResponse()
  @ApiForbiddenResponse(ADMIN_ONLY)
  removeModerator(
    @Param('userId', ParseUUIDPipe) userId: string,
    @CurrentUser() user: { id: string },
  ): Promise<void> {
    return this.team.removeModerator(userId, user.id);
  }
}
