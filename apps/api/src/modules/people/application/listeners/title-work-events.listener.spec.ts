import { MediaType } from '@/common/enums/media-type.enum';
import { MediaSyncedEvent } from '@/modules/ingestion/public';

import { type PersonWorkEventService } from '../services/person-work-event.service';

import { TitleWorkEventsListener } from './title-work-events.listener';

describe('TitleWorkEventsListener', () => {
  it('records the synced title with its media type', async () => {
    const workEvents = { recordTitleSynced: jest.fn().mockResolvedValue(undefined) };
    const listener = new TitleWorkEventsListener(workEvents as unknown as PersonWorkEventService);

    await listener.handleMediaSynced(new MediaSyncedEvent(1399, 'show', 'media-1'));

    expect(workEvents.recordTitleSynced).toHaveBeenCalledWith({
      mediaType: MediaType.SHOW,
      titleTmdbId: 1399,
    });
  });

  it('swallows a failure so the title sync is not affected', async () => {
    const workEvents = { recordTitleSynced: jest.fn().mockRejectedValue(new Error('db down')) };
    const listener = new TitleWorkEventsListener(workEvents as unknown as PersonWorkEventService);

    await expect(
      listener.handleMediaSynced(new MediaSyncedEvent(550, 'movie', 'media-2')),
    ).resolves.toBeUndefined();
  });
});
