import * as fc from 'fast-check';

import { NOTIFICATION_TRIGGER } from '../entities/user-notification.entity';

import { hasItemsToReview, toImportReviewNotification } from './import-review-notification.policy';

const countArb = fc.nat({ max: 5000 });
const noticeArb = fc.record({
  userId: fc.uuid(),
  source: fc.option(fc.constantFrom('kinorium', 'kinobaza', 'imdb', 'letterboxd', 'tmdb'), {
    nil: null,
  }),
  missingTitles: countArb,
  showsWithoutProgress: countArb,
});

describe('toImportReviewNotification', () => {
  it('makes a notification exactly when something waits for review', () => {
    fc.assert(
      fc.property(noticeArb, (notice) => {
        const notification = toImportReviewNotification(notice);
        expect(notification !== null).toBe(hasItemsToReview(notice));
      }),
    );
  });

  it('keeps the counts and the source, with no title and no subscription', () => {
    fc.assert(
      fc.property(
        noticeArb.filter((notice) => hasItemsToReview(notice)),
        (notice) => {
          expect(toImportReviewNotification(notice)).toEqual({
            userId: notice.userId,
            mediaItemId: null,
            subscriptionId: null,
            trigger: NOTIFICATION_TRIGGER.IMPORT_REVIEW,
            payload: {
              ...(notice.source === null ? {} : { importSource: notice.source }),
              missingTitles: notice.missingTitles,
              showsWithoutProgress: notice.showsWithoutProgress,
            },
          });
        },
      ),
    );
  });

  it('names the source only when the whole import came from one', () => {
    fc.assert(
      fc.property(
        noticeArb.filter((notice) => hasItemsToReview(notice)),
        (notice) => {
          const payload = toImportReviewNotification(notice)?.payload;
          expect(payload?.importSource).toBe(notice.source ?? undefined);
          expect(payload !== null && payload !== undefined && 'importSource' in payload).toBe(
            notice.source !== null,
          );
        },
      ),
    );
  });

  it('skips an import that left nothing behind', () => {
    expect(
      toImportReviewNotification({
        userId: 'user-1',
        source: 'imdb',
        missingTitles: 0,
        showsWithoutProgress: 0,
      }),
    ).toBeNull();
  });
});
