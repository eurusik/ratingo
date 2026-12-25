import { type EventEmitter2 } from '@nestjs/event-emitter';

import { UserMediaRatingsImportedEvent } from '../domain/events/user-media-ratings-imported.event';

interface ImportedTitle {
  mediaItemId: string;
  rating: number | null;
}

export async function announceImportedRatings(
  eventEmitter: EventEmitter2,
  titles: readonly ImportedTitle[],
): Promise<void> {
  const ratedIds = titles.filter(({ rating }) => rating !== null).map((title) => title.mediaItemId);
  if (ratedIds.length === 0) return;
  await eventEmitter.emitAsync(
    UserMediaRatingsImportedEvent.eventName,
    new UserMediaRatingsImportedEvent(ratedIds),
  );
}
