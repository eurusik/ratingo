import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { AppException, NotFoundException } from '@/common/exceptions';
import { errorMessage } from '@/common/utils/error.utils';
import type { RoleEvent } from '@/modules/fixes/domain/entities/role-event.entity';
import type { TeamCandidate } from '@/modules/fixes/domain/entities/team-candidate.entity';
import type { TeamMember } from '@/modules/fixes/domain/entities/team-member.entity';
import {
  TEAM_REPOSITORY,
  type ITeamRepository,
} from '@/modules/fixes/domain/repositories/team.repository.interface';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import { ModerationNotifier } from '@/modules/user-actions/public';

const CANDIDATES_LIMIT = 10;
const ROLE_EVENTS_LIMIT = 30;

@Injectable()
export class TeamService {
  private readonly logger = new Logger(TeamService.name);

  constructor(
    @Inject(TEAM_REPOSITORY)
    private readonly team: ITeamRepository,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
    private readonly notifier: ModerationNotifier,
  ) {}

  list(): Promise<TeamMember[]> {
    return this.team.list();
  }

  searchCandidates(name: string): Promise<TeamCandidate[]> {
    return this.team.searchCandidates(name, CANDIDATES_LIMIT);
  }

  listRoleEvents(): Promise<RoleEvent[]> {
    return this.team.listRoleEvents(ROLE_EVENTS_LIMIT);
  }

  async addModerator(userId: string, actorId: string): Promise<TeamMember[]> {
    const account = await this.team.findAccount(userId);
    if (!account) {
      throw new NotFoundException(ErrorCode.RESOURCE_NOT_FOUND, 'No such user', { userId });
    }
    if (account.isAdmin) {
      throw new AppException(
        ErrorCode.RESOURCE_CONFLICT,
        'An admin is in the team already',
        HttpStatus.CONFLICT,
      );
    }
    const isNew = await this.team.grantModerator({
      userId,
      grantedBy: actorId,
      now: this.clock.now(),
    });
    if (isNew) {
      this.logger.log({ message: 'moderation.role_granted', userId, actorId });
      await this.tellNewModerator(userId);
    }
    return this.team.list();
  }

  async removeModerator(userId: string, actorId: string): Promise<void> {
    const wasModerator = await this.team.revokeModerator({
      userId,
      revokedBy: actorId,
      now: this.clock.now(),
    });
    if (wasModerator) {
      this.logger.log({ message: 'moderation.role_revoked', userId, actorId });
    }
  }

  markWelcomeSeen(userId: string): Promise<void> {
    return this.team.markWelcomeSeen(userId, this.clock.now());
  }

  private async tellNewModerator(userId: string): Promise<void> {
    try {
      await this.notifier.notifyAppointed(userId);
    } catch (error) {
      this.logger.error({
        message: 'moderation.appointment_notice_failed',
        userId,
        reason: errorMessage(error),
      });
    }
  }
}
