import { Inject, Injectable, Logger } from '@nestjs/common';

import { MS_PER_DAY } from '@/common/constants';
import { errorMessage } from '@/common/utils/error.utils';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

import {
  PERSON_WORK_NOTIFY_WINDOW_DAYS,
  PERSON_WORK_SWEEP_TITLE_LIMIT,
} from '../domain/constants/person-work-notification.constants';
import { type PersonWorkTitle } from '../domain/entities/user-notification.entity';
import {
  type INotifiableTitlePort,
  NOTIFIABLE_TITLE_PORT,
} from '../domain/ports/notifiable-title.port';
import {
  type IPersonWorkNotificationRepository,
  PERSON_WORK_NOTIFICATION_REPOSITORY,
  type PersonWorkDelivery,
} from '../domain/repositories/person-work-notification.repository.interface';

const SKIP_REASON_TITLE_NOT_NOTIFIABLE = 'title is not a ready, eligible catalog title';

@Injectable()
export class PersonWorkNotifier {
  private readonly logger = new Logger(PersonWorkNotifier.name);

  constructor(
    @Inject(NOTIFIABLE_TITLE_PORT)
    private readonly notifiableTitles: INotifiableTitlePort,
    @Inject(PERSON_WORK_NOTIFICATION_REPOSITORY)
    private readonly repository: IPersonWorkNotificationRepository,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async notifyPersonWork(title: PersonWorkTitle): Promise<number> {
    const delivery = await this.deliverToFollowers(title);
    if (delivery && delivery.claimedEvents > 0) {
      this.logger.log({ message: 'person-work.notify.finished', ...title, ...delivery });
    }
    return delivery?.notifications ?? 0;
  }

  async sweepUnclaimedTitles(): Promise<number> {
    const titles = await this.repository.findTitlesWithUnclaimedEvents(
      this.notifyWindowStart(this.clock.now()),
      PERSON_WORK_SWEEP_TITLE_LIMIT,
    );
    let claimedEvents = 0;
    let notifications = 0;
    let skippedTitles = 0;
    let failedTitles = 0;
    for (const title of titles) {
      try {
        const delivery = await this.deliverToFollowers(title);
        if (!delivery) {
          skippedTitles++;
          continue;
        }
        claimedEvents += delivery.claimedEvents;
        notifications += delivery.notifications;
      } catch (error) {
        failedTitles++;
        this.logger.warn({
          message: 'person-work.sweep.title-failed',
          ...title,
          reason: errorMessage(error),
        });
      }
    }
    this.logger.log({
      message: 'person-work.sweep.finished',
      titles: titles.length,
      skippedTitles,
      failedTitles,
      claimedEvents,
      notifications,
    });
    return notifications;
  }

  private async deliverToFollowers(title: PersonWorkTitle): Promise<PersonWorkDelivery | null> {
    const mediaItemId = await this.notifiableTitles.findNotifiableMediaItemId(title);
    if (!mediaItemId) {
      this.logger.debug({
        message: 'person-work.notify.skipped',
        reason: SKIP_REASON_TITLE_NOT_NOTIFIABLE,
        ...title,
      });
      return null;
    }

    const claimedAt = this.clock.now();
    return this.repository.notifyFollowersOfUnclaimedEvents(title, mediaItemId, {
      claimedAt,
      notifySince: this.notifyWindowStart(claimedAt),
    });
  }

  private notifyWindowStart(now: Date): Date {
    return new Date(now.getTime() - PERSON_WORK_NOTIFY_WINDOW_DAYS * MS_PER_DAY);
  }
}
