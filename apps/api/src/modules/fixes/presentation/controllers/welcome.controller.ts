import { Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import { CurrentUser } from '@/modules/auth/public';
import { TeamService } from '@/modules/fixes/application/services/team.service';

import { ModeratorJwtGuard } from '../guards/moderator-jwt.guard';

@ApiTags('Moderation')
@ApiBearerAuth()
@UseGuards(ModeratorJwtGuard)
@Controller('moderation/welcome')
export class WelcomeController {
  constructor(private readonly team: TeamService) {}

  @Post('seen')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Do not show this moderator the welcome or the news again',
    description:
      'A repeated request changes nothing. A new grant brings the welcome back, a new batch of features brings the news.',
  })
  @ApiNoContentResponse()
  @ApiForbiddenResponse({
    description: 'MODERATION_ACCESS_REQUIRED when the person is not a moderator (any more)',
  })
  markSeen(@CurrentUser() user: { id: string }): Promise<void> {
    return this.team.markWelcomeSeen(user.id);
  }
}
