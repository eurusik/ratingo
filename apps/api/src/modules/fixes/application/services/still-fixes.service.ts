import { Inject, Injectable, Logger } from '@nestjs/common';

import { FixField } from '@/modules/fixes/domain/constants/fix.constants';
import type { ModeratedStills } from '@/modules/fixes/domain/entities/still.entity';
import { FixValueProblem } from '@/modules/fixes/domain/errors/fix.errors';
import { arrangeStills } from '@/modules/fixes/domain/policies/still-list.policy';
import {
  type ITitleStillsPort,
  TITLE_STILLS_PORT,
} from '@/modules/fixes/domain/ports/title-stills.port';
import type { SavedChange } from '@/modules/fixes/domain/repositories/fix.repository.interface';
import {
  type IStillRepository,
  STILL_REPOSITORY,
  type StillFixCommand,
} from '@/modules/fixes/domain/repositories/still.repository.interface';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

import { toInvalidValue } from '../errors/invalid-fix-value.exception';

import { ChangedPageService } from './changed-page.service';

@Injectable()
export class StillFixesService {
  private readonly logger = new Logger(StillFixesService.name);

  constructor(
    @Inject(STILL_REPOSITORY)
    private readonly stills: IStillRepository,
    @Inject(TITLE_STILLS_PORT)
    private readonly source: ITitleStillsPort,
    private readonly changedPage: ChangedPageService,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async list(mediaItemId: string): Promise<ModeratedStills> {
    const { title, edits, backdropPaths } = await this.stills.findEdits(mediaItemId);
    return arrangeStills(await this.source.listStills(title), edits, backdropPaths);
  }

  async publish(request: Omit<StillFixCommand, 'now'>): Promise<SavedChange | null> {
    const { mediaItemId, path, isHidden } = request;
    if (isHidden) await this.requireStill(mediaItemId, path);
    const { title, change } = await this.stills.publish({ ...request, now: this.clock.now() });
    if (change) {
      this.logger.log({
        message: 'overrides.published',
        mediaItemId,
        changes: [{ field: change.field, overrideId: change.overrideId, seq: change.seq }],
        still: { path, isHidden },
      });
      await this.changedPage.refresh(title);
    }
    return change;
  }

  private async requireStill(mediaItemId: string, path: string): Promise<void> {
    const { title } = await this.stills.findEdits(mediaItemId);
    const known = await this.source.listStills(title);
    if (!known.some((still) => still.path === path)) {
      throw toInvalidValue(FixField.MEDIA_STILLS, FixValueProblem.STILL_UNKNOWN);
    }
  }
}
