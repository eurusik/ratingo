import { Injectable } from '@nestjs/common';

import { ModerationAction } from '@/modules/fixes/domain/constants/moderation.constants';

import { ModeratorJwtGuard } from './moderator-jwt.guard';

@Injectable()
export class TeamManagerJwtGuard extends ModeratorJwtGuard {
  protected override readonly action = ModerationAction.MANAGE_MODERATORS;
}
