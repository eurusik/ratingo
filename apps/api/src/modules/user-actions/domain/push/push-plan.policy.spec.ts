import * as fc from 'fast-check';

import { MediaType } from '@/common/enums/media-type.enum';

import { NOTIFICATION_TRIGGER } from '../entities/user-notification.entity';

import type { PushCandidate } from './push-candidate.entity';
import type { PushBanner } from './push-banner';
import type { PushDevice } from './push-device.entity';
import {
  bannerOfClaimed,
  type DuePush,
  planPushes,
  PUSH_TRIGGERS,
  receivesBanner,
} from './push-plan.policy';
import {
  minutesBefore,
  NOON_IN_KYIV as NOW,
  pushCandidate,
  pushDevice,
  pushTitle,
  replyCandidate,
  timeOnThatDay as at,
} from '@/modules/user-actions/push.testing';

const plan = (
  candidates: PushCandidate[],
  devices: PushDevice[] = [pushDevice()],
  now = NOW,
  replyWaitMinutes = 1,
): PushBanner[] =>
  planPushes({ userId: 'u1', devices, candidates }, now, replyWaitMinutes).map((push) =>
    bannerOfClaimed(push, push.notificationIds),
  );

const ago = (minutes: number): Pick<PushCandidate, 'createdAt'> => ({
  createdAt: minutesBefore(NOW, minutes),
});
const pushedAgo = (minutes: number): Pick<PushCandidate, 'createdAt' | 'handledAt'> => ({
  handledAt: minutesBefore(NOW, minutes),
  ...ago(200),
});

describe('planPushes', () => {
  describe('replies', () => {
    it('sends one reply at once', () => {
      const reply = replyCandidate();
      expect(plan([reply])).toEqual([
        {
          content: {
            kind: 'reply',
            title: reply.title,
            reply: reply.reply,
            openReplyId: reply.reply?.replyId,
          },
          notificationIds: [reply.id],
          newestAt: reply.createdAt,
        },
      ]);
    });

    it('waits the set minutes while the site is open, then sends if still unread', () => {
      const open = [pushDevice({ activeAt: minutesBefore(NOW, 1) })];
      expect(plan([replyCandidate({}, ago(2))], open, NOW, 3)).toEqual([]);
      expect(plan([replyCandidate({}, ago(3))], open, NOW, 3)).toHaveLength(1);
      expect(plan([replyCandidate({}, ago(0))], open, NOW, 0)).toHaveLength(1);
    });

    it('does not wait when the site is closed', () => {
      expect(plan([replyCandidate({}, ago(0))], [pushDevice()], NOW, 60)).toHaveLength(1);
    });

    it('sends the next banner of one thread an hour later, counting what is still unread', () => {
      const fresh = replyCandidate({ actorId: 'marta', actorUsername: 'marta' });
      expect(plan([replyCandidate({}, pushedAgo(59)), fresh])).toEqual([]);

      const earlier = replyCandidate({}, pushedAgo(60));
      const [banner] = plan([earlier, fresh]);
      expect(banner.content).toMatchObject({
        kind: 'thread',
        repliesCount: 2,
        othersCount: 1,
        openReplyId: earlier.reply?.replyId,
      });
      expect(banner.notificationIds).toEqual([fresh.id]);
    });

    it('lets another thread through while the first one cools down', () => {
      const other = replyCandidate({ reviewId: 'review-2' });
      const [banner] = plan([replyCandidate({}, pushedAgo(10)), replyCandidate(), other]);
      expect(banner.notificationIds).toEqual([other.id]);
    });

    it('puts several threads into one banner', () => {
      const [banner, ...rest] = plan([
        replyCandidate(),
        replyCandidate({ reviewId: 'review-2' }, { title: pushTitle('the-bear') }),
      ]);
      expect(rest).toEqual([]);
      expect(banner.content).toMatchObject({ kind: 'threads', repliesCount: 2 });
    });
  });

  describe('releases', () => {
    it('waits until ten minutes pass without news', () => {
      expect(plan([pushCandidate(ago(9))])).toEqual([]);
      expect(plan([pushCandidate(ago(10))])).toHaveLength(1);
    });

    it('waits no longer than 45 minutes in all', () => {
      expect(plan([pushCandidate(ago(44)), pushCandidate(ago(1))])).toEqual([]);
      expect(plan([pushCandidate(ago(45)), pushCandidate(ago(1))])).toHaveLength(1);
    });

    it('merges titles and says whether there are movies', () => {
      const show = pushCandidate();
      const movie = pushCandidate({
        trigger: NOTIFICATION_TRIGGER.RELEASE,
        title: pushTitle('dune', { type: MediaType.MOVIE }),
      });
      const other = pushCandidate({ title: pushTitle('the-bear') });
      expect(plan([show, movie])[0].content).toMatchObject({ kind: 'releases', hasMovies: true });
      expect(plan([show, other])[0].content).toMatchObject({ kind: 'releases', hasMovies: false });
    });
  });

  it('never pushes reactions', () => {
    expect(PUSH_TRIGGERS).not.toContain(NOTIFICATION_TRIGGER.REVIEW_REACTION);
  });

  describe('quiet hours', () => {
    const planAt = (time: string, devices?: PushDevice[]): number =>
      plan([replyCandidate({}, { createdAt: at('00:00') })], devices, at(time)).length;

    it('stays silent from 23:00 to 8:00 in Kyiv', () => {
      expect(planAt('20:59')).toBe(1);
      expect(planAt('21:00')).toBe(0);
      expect(planAt('05:59')).toBe(0);
      expect(planAt('06:00')).toBe(1);
    });

    it('goes by the device opened last', () => {
      const home = pushDevice({ id: 'home', lastSeenAt: at('00:00') });
      const inNewYork = pushDevice({
        id: 'travel',
        timezone: 'America/New_York',
        lastSeenAt: at('01:00'),
      });
      expect(planAt('10:00', [home, inNewYork])).toBe(0);
      expect(planAt('10:00', [inNewYork, home].reverse())).toBe(0);
      expect(planAt('21:30', [home, inNewYork])).toBe(1);
    });

    it('sends at most two banners in the morning', () => {
      const night = { createdAt: at('00:00') };
      const banners = plan(
        [
          replyCandidate({}, night),
          replyCandidate({ reviewId: 'review-2' }, night),
          pushCandidate(night),
          pushCandidate({ ...night, title: pushTitle('the-bear') }),
        ],
        undefined,
        at('06:00'),
      );
      expect(banners.map(({ content }) => content.kind)).toEqual(['threads', 'releases']);
    });
  });

  it('sends nothing older than the device or older than a day', () => {
    const device = pushDevice({ createdAt: minutesBefore(NOW, 30) });
    expect(plan([replyCandidate({}, ago(31))], [device])).toEqual([]);
    expect(plan([replyCandidate({}, ago(24 * 60))])).toEqual([]);
  });

  it('skips a second device that was switched on after the news', () => {
    const [banner] = plan([replyCandidate({}, ago(20))]);
    expect(receivesBanner(pushDevice(), banner)).toBe(true);
    expect(receivesBanner(pushDevice({ createdAt: minutesBefore(NOW, 5) }), banner)).toBe(false);
  });

  it('never plans a handled row, a row twice, or more than two banners', () => {
    const candidate = fc
      .record({
        isReply: fc.boolean(),
        group: fc.integer({ min: 1, max: 4 }),
        createdAgo: fc.integer({ min: 0, max: 2000 }),
        handledAgo: fc.option(fc.integer({ min: 0, max: 300 })),
      })
      .map(({ isReply, group, createdAgo, handledAgo }) => {
        const times = {
          ...ago(createdAgo),
          handledAt: handledAgo === null ? null : minutesBefore(NOW, handledAgo),
          title: pushTitle(`title-${group}`),
        };
        return isReply
          ? replyCandidate({ reviewId: `review-${group}` }, times)
          : pushCandidate(times);
      });
    fc.assert(
      fc.property(fc.array(candidate, { maxLength: 12 }), (candidates) => {
        const banners = plan(candidates);
        const ids = banners.flatMap(({ notificationIds }) => notificationIds);
        const handled = candidates.filter(({ handledAt }) => handledAt).map(({ id }) => id);
        expect(banners.length).toBeLessThanOrEqual(2);
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids.filter((id) => handled.includes(id))).toEqual([]);
      }),
    );
  });
});

describe('bannerOfClaimed', () => {
  const duePush = (candidates: PushCandidate[]): DuePush =>
    planPushes({ userId: 'u1', devices: [pushDevice()], candidates }, NOW, 1)[0];

  it('does not name a title that was unfollowed after planning', () => {
    const kept = pushCandidate({ title: pushTitle('kept') });
    const unfollowed = pushCandidate({ title: pushTitle('unfollowed') });
    const banner = bannerOfClaimed(duePush([kept, unfollowed]), [kept.id]);
    expect(banner.content).toMatchObject({ kind: 'release', title: { id: 'kept' } });
    expect(banner.notificationIds).toEqual([kept.id]);
  });

  it('does not quote or count a reply that was read after planning', () => {
    const older = replyCandidate({ content: 'older' }, ago(3));
    const read = replyCandidate({ content: 'read' }, ago(1));
    const banner = bannerOfClaimed(duePush([older, read]), [older.id]);
    expect(banner.content).toMatchObject({ kind: 'reply', reply: { content: 'older' } });
    expect(banner.newestAt).toEqual(older.createdAt);
  });

  it('opens the thread that is left when the other one was read', () => {
    const kept = replyCandidate({ reviewId: 'review-1' });
    const alreadyPushed = replyCandidate({ reviewId: 'review-2' }, pushedAgo(90));
    const read = replyCandidate({ reviewId: 'review-2' });
    const banner = bannerOfClaimed(duePush([kept, alreadyPushed, read]), [kept.id]);
    expect(banner.content).toMatchObject({ kind: 'reply', reply: { reviewId: 'review-1' } });
  });
});
