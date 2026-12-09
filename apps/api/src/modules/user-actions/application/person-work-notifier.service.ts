import { Inject, Injectable, Logger } from '@nestjs/common';

import { errorMessage } from '@/common/utils/error.utils';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

import {
  type IPersonWorkNotificationRepository,
  PERSON_WORK_NOTIFICATION_REPOSITORY,
  type PersonWorkTitle,
} from '../domain/repositories/person-work-notification.repository.interface';

const SKIP_REASON_TITLE_NOT_NOTIFIABLE = 'title is not a ready, eligible catalog title';

@Injectable()
export class PersonWorkNotifier {
  private readonly logger = new Logger(PersonWorkNotifier.name);

  constructor(
    @Inject(PERSON_WORK_NOTIFICATION_REPOSITORY)
    private readonly repository: IPersonWorkNotificationRepository,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async notifyPersonWork(title: PersonWorkTitle): Promise<number> {
    const mediaItemId = await this.repository.findNotifiableMediaItemId(title);
    if (!mediaItemId) {
      this.logger.log({
        message: 'person-work.notify.skipped',
        reason: SKIP_REASON_TITLE_NOT_NOTIFIABLE,
        ...title,
      });
      return 0;
    }

    const eventIds = await this.repository.claimEvents(title, this.clock.now());
    if (eventIds.length === 0) return 0;

    const created = await this.notifyClaimedFollowers(mediaItemId, eventIds);
    this.logger.log({
      message: 'person-work.notify.finished',
      ...title,
      events: eventIds.length,
      notifications: created,
    });
    return created;
  }

  private async notifyClaimedFollowers(mediaItemId: string, eventIds: string[]): Promise<number> {
    try {
      return await this.repository.notifyFollowers(mediaItemId, eventIds);
    } catch (error) {
      await this.handBackClaims(eventIds);
      throw error;
    }
  }

  private async handBackClaims(eventIds: string[]): Promise<void> {
    try {
      await this.repository.releaseClaims(eventIds);
    } catch (error) {
      this.logger.error({
        message: 'person-work.notify.hand-back-failed',
        reason: `could not hand back claimed events, they stay notified: ${errorMessage(error)}`,
        events: eventIds.length,
      });
    }
  }
}
