import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';

import { Queue } from 'bullmq';

import { type IPersonWorkNotifierPort } from '@/modules/people/domain/ports/person-work-notifier.port';
import { type PersonCreditKey } from '@/modules/people/domain/utils/person-credit-key';
import { buildNotifyPersonWorkJobId } from '@/modules/people/domain/utils/person-work-job-ids';
import {
  NOTIFY_PERSON_WORK_JOB,
  type NotifyPersonWorkJobData,
  USER_NOTIFICATIONS_QUEUE,
} from '@/modules/shared/contracts';

export const NOTIFY_PERSON_WORK_JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: 'exponential' as const, delay: 60_000 },
  removeOnComplete: true,
  removeOnFail: true,
} as const;

@Injectable()
export class BullMqPersonWorkNotifierAdapter implements IPersonWorkNotifierPort {
  constructor(
    @InjectQueue(USER_NOTIFICATIONS_QUEUE)
    private readonly queue: Queue,
  ) {}

  async requestNotification(title: PersonCreditKey): Promise<void> {
    await this.queue.add(
      NOTIFY_PERSON_WORK_JOB,
      {
        mediaType: title.mediaType,
        titleTmdbId: title.titleTmdbId,
      } satisfies NotifyPersonWorkJobData,
      { ...NOTIFY_PERSON_WORK_JOB_OPTIONS, jobId: buildNotifyPersonWorkJobId(title) },
    );
  }
}
