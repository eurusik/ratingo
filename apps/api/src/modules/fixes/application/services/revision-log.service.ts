import { Inject, Injectable, Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { NotFoundException } from '@/common/exceptions';
import type { RevisionDetails } from '@/modules/fixes/domain/entities/revision-record.entity';
import { describeRevision } from '@/modules/fixes/domain/policies/revision-details.policy';
import {
  FIX_REPOSITORY,
  type IFixRepository,
  type RevertCommand,
  type SavedChange,
} from '@/modules/fixes/domain/repositories/fix.repository.interface';
import {
  REVISION_LOG_REPOSITORY,
  type IRevisionLogRepository,
  type RevisionPage,
  type RevisionPageQuery,
} from '@/modules/fixes/domain/repositories/revision-log.repository.interface';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

import { ChangedPageService } from './changed-page.service';

@Injectable()
export class RevisionLogService {
  private readonly logger = new Logger(RevisionLogService.name);

  constructor(
    @Inject(REVISION_LOG_REPOSITORY)
    private readonly log: IRevisionLogRepository,
    @Inject(FIX_REPOSITORY)
    private readonly fixes: IFixRepository,
    private readonly changedPage: ChangedPageService,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  list(query: RevisionPageQuery): Promise<RevisionPage> {
    return this.log.list(query);
  }

  async describe(revisionId: string, readerId: string): Promise<RevisionDetails> {
    const history = await this.log.findHistory(revisionId);
    const details = history && describeRevision(history, revisionId, readerId);
    if (!details) {
      throw new NotFoundException(ErrorCode.RESOURCE_NOT_FOUND, 'Change not found', {
        revisionId,
      });
    }
    return details;
  }

  async revert(command: Omit<RevertCommand, 'now'>): Promise<SavedChange> {
    const { title, change } = await this.fixes.revert({ ...command, now: this.clock.now() });
    this.logger.log({
      message: 'overrides.reverted',
      revertedRevisionId: command.revisionId,
      overrideId: change.overrideId,
      seq: change.seq,
    });
    await this.changedPage.refresh(title);
    return change;
  }
}
