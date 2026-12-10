import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';

import { Queue } from 'bullmq';

import { MediaType } from '@/common/enums/media-type.enum';
import { buildSyncMediaJobId } from '@/modules/ingestion/public';
import { type ITitleImportPort } from '@/modules/people/domain/ports/title-import.port';
import { type PersonCreditKey } from '@/modules/people/domain/utils/person-credit-key';
import { INGESTION_QUEUE, IngestionJob, type SyncMediaJobData } from '@/modules/shared/contracts';

@Injectable()
export class BullMqTitleImportAdapter implements ITitleImportPort {
  constructor(
    @InjectQueue(INGESTION_QUEUE)
    private readonly queue: Queue,
  ) {}

  async requestImports(titles: readonly PersonCreditKey[]): Promise<void> {
    if (titles.length === 0) {
      return;
    }
    await this.queue.addBulk(
      titles.map(({ mediaType, titleTmdbId }) => ({
        name: mediaType === MediaType.MOVIE ? IngestionJob.SYNC_MOVIE : IngestionJob.SYNC_SHOW,
        data: { tmdbId: titleTmdbId } satisfies SyncMediaJobData,
        opts: { jobId: buildSyncMediaJobId(mediaType, titleTmdbId, 'oneshot') },
      })),
    );
  }
}
