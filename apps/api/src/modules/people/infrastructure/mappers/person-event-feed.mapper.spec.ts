import { MediaType } from '@/common/enums/media-type.enum';
import { utcDateFromDayId } from '@/common/utils/date.util';

import { toEventFeedCandidate, type EventFeedCandidateRow } from './person-event-feed.mapper';

const row: EventFeedCandidateRow = {
  personTmdbId: 100,
  personName: 'Ann',
  personProfilePath: null,
  personIsAdult: false,
  followedAt: utcDateFromDayId('20261201'),
  notifyGroups: null,
  kind: 'announced',
  mediaType: MediaType.MOVIE,
  titleTmdbId: 1,
  creditGroups: null,
  jobs: null,
  character: null,
  title: 'Film',
  posterPath: null,
  releaseDate: null,
  titleStatus: 'Planned',
  occurredAt: utcDateFromDayId('20261209'),
  mediaItemId: 'media-1',
  mediaSlug: 'film',
};

describe('toEventFeedCandidate', () => {
  it('turns missing lists into empty ones and links the catalog title', () => {
    expect(toEventFeedCandidate(row)).toMatchObject({
      creditGroups: [],
      jobs: [],
      media: { id: 'media-1', slug: 'film' },
    });
  });

  it('leaves media null when the title is not in the catalog', () => {
    expect(toEventFeedCandidate({ ...row, mediaItemId: null, mediaSlug: null }).media).toBeNull();
  });
});
