import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';

import { type Queue } from 'bullmq';

import {
  TitleRefreshStatus,
  type TitleRefreshStatusType,
} from '@/modules/fixes/domain/constants/title-refresh.constants';
import { type TitleIdentity } from '@/modules/fixes/domain/entities/title-identity.entity';
import { type ITitleRefreshPort } from '@/modules/fixes/domain/ports/title-refresh.port';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import {
  IngestionJob,
  type RefreshTitleJobData,
  type RefreshTitleJobResult,
  TITLE_REFRESH_QUEUE,
  TitleRefreshOutcome,
} from '@/modules/shared/contracts';

const STATUS_OF_OUTCOME = {
  [TitleRefreshOutcome.UPDATED]: TitleRefreshStatus.UPDATED,
  [TitleRefreshOutcome.NOT_ON_SOURCE]: TitleRefreshStatus.NOT_ON_SOURCE,
} as const;

@Injectable()
export class BullMqTitleRefreshAdapter implements ITitleRefreshPort {
  constructor(
    @InjectQueue(TITLE_REFRESH_QUEUE)
    private readonly queue: Queue<RefreshTitleJobData, RefreshTitleJobResult>,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async start({ type, tmdbId }: TitleIdentity): Promise<string> {
    const refreshOfTitle = `refresh_${type}_${tmdbId}`;
    const job = await this.queue.add(
      IngestionJob.REFRESH_TITLE,
      { type, tmdbId },
      {
        jobId: `${refreshOfTitle}_${this.clock.now().getTime()}`,
        deduplication: { id: refreshOfTitle },
      },
    );
    return String(job.id);
  }

  async findStatus(refreshId: string): Promise<TitleRefreshStatusType | null> {
    const state = await this.queue.getJobState(refreshId);
    if (state === 'unknown') return null;
    if (state === 'failed') return TitleRefreshStatus.FAILED;
    if (state !== 'completed') return TitleRefreshStatus.RUNNING;
    const job = await this.queue.getJob(refreshId);
    return job ? STATUS_OF_OUTCOME[job.returnvalue.outcome] : null;
  }
}
