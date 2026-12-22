import { type Job } from 'bullmq';

import { MediaType } from '@/common/enums/media-type.enum';
import { type NotifyPersonWorkJobData } from '@/modules/shared/contracts';
import { USER_NOTIFICATIONS_JOB } from '@/modules/user-actions/user-actions.constants';
import { type MovieReleaseNotifier } from '../movie-release-notifier.service';
import { type PersonWorkNotifier } from '../person-work-notifier.service';
import { type PushDeliveryService } from '../push/push-delivery.service';
import { type ReviewReplyNotifier } from '../review-reply-notifier.service';

import { UserNotificationsWorker } from './user-notifications.worker';

function setup() {
  const movieReleaseNotifier = { notifyMovieReleases: jest.fn().mockResolvedValue(0) };
  const personWorkNotifier = {
    notifyPersonWork: jest.fn().mockResolvedValue(0),
    sweepUnclaimedTitles: jest.fn().mockResolvedValue(0),
  };
  const reviewReplyNotifier = {
    notifyReply: jest.fn().mockResolvedValue(1),
    backfill: jest.fn().mockResolvedValue({ replies: 0, created: 0 }),
  };
  const pushDelivery = { deliverDue: jest.fn().mockResolvedValue(undefined) };
  const worker = new UserNotificationsWorker(
    movieReleaseNotifier as unknown as MovieReleaseNotifier,
    personWorkNotifier as unknown as PersonWorkNotifier,
    reviewReplyNotifier as unknown as ReviewReplyNotifier,
    pushDelivery as unknown as PushDeliveryService,
  );
  return { worker, movieReleaseNotifier, personWorkNotifier, reviewReplyNotifier, pushDelivery };
}

describe('UserNotificationsWorker', () => {
  it('runs the movie release notifier for its job', async () => {
    const { worker, movieReleaseNotifier } = setup();

    await worker.process({ name: USER_NOTIFICATIONS_JOB.NOTIFY_MOVIE_RELEASES } as Job);

    expect(movieReleaseNotifier.notifyMovieReleases).toHaveBeenCalledTimes(1);
  });

  it('delivers due pushes for its job', async () => {
    const { worker, pushDelivery } = setup();

    await worker.process({ name: USER_NOTIFICATIONS_JOB.DELIVER_PUSH } as Job);

    expect(pushDelivery.deliverDue).toHaveBeenCalledTimes(1);
  });

  it('runs the person work notifier for the title of its job', async () => {
    const { worker, personWorkNotifier } = setup();
    const data = {
      mediaType: MediaType.SHOW,
      titleTmdbId: 1399,
    } satisfies NotifyPersonWorkJobData;

    await worker.process({ name: USER_NOTIFICATIONS_JOB.NOTIFY_PERSON_WORK, data } as Job);

    expect(personWorkNotifier.notifyPersonWork).toHaveBeenCalledWith({
      mediaType: MediaType.SHOW,
      titleTmdbId: 1399,
    });
  });

  it('runs the person work sweep for its job', async () => {
    const { worker, personWorkNotifier } = setup();

    await worker.process({ name: USER_NOTIFICATIONS_JOB.SWEEP_PERSON_WORK } as Job);

    expect(personWorkNotifier.sweepUnclaimedTitles).toHaveBeenCalledTimes(1);
  });

  it('notifies about the reply of its job', async () => {
    const { worker, reviewReplyNotifier } = setup();

    await worker.process({
      name: USER_NOTIFICATIONS_JOB.NOTIFY_REVIEW_REPLY,
      data: { replyId: 'reply-1' },
    } as Job);

    expect(reviewReplyNotifier.notifyReply).toHaveBeenCalledWith('reply-1');
  });

  it('runs the reply backfill with the window of its job', async () => {
    const { worker, reviewReplyNotifier } = setup();

    await worker.process({
      name: USER_NOTIFICATIONS_JOB.BACKFILL_REVIEW_REPLY_NOTIFICATIONS,
      data: { sinceDays: 30, unreadDays: 7 },
    } as Job);

    expect(reviewReplyNotifier.backfill).toHaveBeenCalledWith({ sinceDays: 30, unreadDays: 7 });
  });

  it('ignores unknown jobs', async () => {
    const { worker, movieReleaseNotifier, personWorkNotifier } = setup();

    await worker.process({ name: 'something-else' } as Job);

    expect(movieReleaseNotifier.notifyMovieReleases).not.toHaveBeenCalled();
    expect(personWorkNotifier.notifyPersonWork).not.toHaveBeenCalled();
  });
});
