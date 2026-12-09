import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

import { errorMessage } from '@/common/utils/error.utils';
import { MediaSyncedEvent } from '@/modules/ingestion/public';

import { PersonStubService } from '../services/person-stub.service';

@Injectable()
export class TitleCreditsStubListener {
  private readonly logger = new Logger(TitleCreditsStubListener.name);

  constructor(private readonly personStubs: PersonStubService) {}

  @OnEvent(MediaSyncedEvent.eventName)
  async handleMediaSynced(event: MediaSyncedEvent): Promise<void> {
    try {
      await this.personStubs.upsertFromTitle(event.mediaItemId);
    } catch (error) {
      this.logger.warn({
        message: 'people.stubs.title_upsert_failed',
        mediaItemId: event.mediaItemId,
        reason: errorMessage(error),
      });
    }
  }
}
