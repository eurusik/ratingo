import { Inject, Injectable, Logger } from '@nestjs/common';

import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

import { type PersonWorkTitle } from '../domain/entities/user-notification.entity';
import {
  type INotifiableTitlePort,
  NOTIFIABLE_TITLE_PORT,
} from '../domain/ports/notifiable-title.port';
import {
  type IPersonWorkNotificationRepository,
  PERSON_WORK_NOTIFICATION_REPOSITORY,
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
    const mediaItemId = await this.notifiableTitles.findNotifiableMediaItemId(title);
    if (!mediaItemId) {
      this.logger.log({
        message: 'person-work.notify.skipped',
        reason: SKIP_REASON_TITLE_NOT_NOTIFIABLE,
        ...title,
      });
      return 0;
    }

    const delivery = await this.repository.notifyFollowersOfUnclaimedEvents(
      title,
      mediaItemId,
      this.clock.now(),
    );
    if (delivery.claimedEvents > 0) {
      this.logger.log({ message: 'person-work.notify.finished', ...title, ...delivery });
    }
    return delivery.notifications;
  }
}
