import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

import { MediaType } from '@/common/enums/media-type.enum';
import { errorMessage } from '@/common/utils/error.utils';
import { MediaSyncedEvent } from '@/modules/ingestion/public';

import { PersonWorkEventService } from '../services/person-work-event.service';

@Injectable()
export class TitleWorkEventsListener {
  private readonly logger = new Logger(TitleWorkEventsListener.name);

  constructor(private readonly workEvents: PersonWorkEventService) {}

  @OnEvent(MediaSyncedEvent.eventName)
  async handleMediaSynced(event: MediaSyncedEvent): Promise<void> {
    try {
      await this.workEvents.recordTitleSynced({
        mediaType: event.type === 'movie' ? MediaType.MOVIE : MediaType.SHOW,
        titleTmdbId: event.tmdbId,
      });
    } catch (error) {
      this.logger.warn({
        message: 'people.events.title_sync_failed',
        mediaType: event.type,
        titleTmdbId: event.tmdbId,
        reason: errorMessage(error),
      });
    }
  }
}
