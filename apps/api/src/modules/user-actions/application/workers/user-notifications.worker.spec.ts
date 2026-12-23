import { type Job } from 'bullmq';

import { MediaType } from '@/common/enums/media-type.enum';
import { type NotifyPersonWorkJobData } from '@/modules/shared/contracts';
import { USER_NOTIFICATIONS_JOB } from '@/modules/user-actions/user-actions.constants';
import { type MovieReleaseNotifier } from '../movie-release-notifier.service';
import { type PersonWorkNotifier } from '../person-work-notifier.service';
import { type ReviewReactionNotifier } from '../review-reaction-notifier.service';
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
  const reviewReactionNotifier = { notifyReaction: jest.fn().mockResolvedValue(1) };
  const worker = new UserNotificationsWorker(
    movieReleaseNotifier as unknown as MovieReleaseNotifier,
    personWorkNotifier as unknown as PersonWorkNotifier,
    reviewReplyNotifier as unknown as ReviewReplyNotifier,
    reviewReactionNotifier as unknown as ReviewReactionNotifier,
  );
  return {
    worker,
    movieReleaseNotifier,
    personWorkNotifier,
    reviewReplyNotifier,
    reviewReactionNotifier,
  };
}

describe('UserNotificationsWorker', () => {
  it('runs the movie release notifier for its job', async () => {
    const { worker, movieReleaseNotifier } = setup();

    await worker.process({ name: USER_NOTIFICATIONS_JOB.NOTIFY_MOVIE_RELEASES } as Job);

    expect(movieReleaseNotifier.notifyMovieReleases).toHaveBeenCalledTimes(1);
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

  it('notifies about the reaction of its job', async () => {
    const { worker, reviewReactionNotifier } = setup();
    const target = { kind: 'review', id: 'review-1' };

    await worker.process({
      name: USER_NOTIFICATIONS_JOB.NOTIFY_REVIEW_REACTION,
      data: { target, actorId: 'viewer' },
    } as Job);

    expect(reviewReactionNotifier.notifyReaction).toHaveBeenCalledWith(target, 'viewer');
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
