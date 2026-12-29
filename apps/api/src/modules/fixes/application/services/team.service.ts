import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { AppException, NotFoundException } from '@/common/exceptions';
import type { TeamMember } from '@/modules/fixes/domain/entities/team-member.entity';
import {
  TEAM_REPOSITORY,
  type ITeamRepository,
} from '@/modules/fixes/domain/repositories/team.repository.interface';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

@Injectable()
export class TeamService {
  private readonly logger = new Logger(TeamService.name);

  constructor(
    @Inject(TEAM_REPOSITORY)
    private readonly team: ITeamRepository,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  list(): Promise<TeamMember[]> {
    return this.team.list();
  }

  async addModerator(username: string, actorId: string): Promise<TeamMember[]> {
    const person = await this.team.findCandidate(username);
    if (!person) {
      throw new NotFoundException(ErrorCode.RESOURCE_NOT_FOUND, 'No such user', { username });
    }
    if (person.isAdmin) {
      throw new AppException(
        ErrorCode.RESOURCE_CONFLICT,
        'An admin is in the team already',
        HttpStatus.CONFLICT,
      );
    }
    const isNew = await this.team.grantModerator({
      userId: person.id,
      grantedBy: actorId,
      now: this.clock.now(),
    });
    if (isNew) {
      this.logger.log({ message: 'moderation.role_granted', userId: person.id, actorId });
    }
    return this.team.list();
  }

  async removeModerator(userId: string, actorId: string): Promise<void> {
    const wasModerator = await this.team.revokeModerator(userId);
    if (wasModerator) {
      this.logger.log({ message: 'moderation.role_revoked', userId, actorId });
    }
  }
}
