import { MS_PER_MINUTE } from '@/common/constants';
import { MediaType } from '@/common/enums/media-type.enum';
import { addUtcDays } from '@/common/utils/date.util';

import { NOTIFICATION_TRIGGER } from '../entities/user-notification.entity';

import { newestOf, oldestOf, PUSH_BANNER, type PushBanner } from './push-banner';
import type { PushCandidate, PushRecipient, PushReply, PushTitle } from './push-candidate.entity';
import type { PushDevice } from './push-device.entity';
import { releaseOfTitle } from './push-release.policy';

export const PUSH_TRIGGERS = [
  NOTIFICATION_TRIGGER.REVIEW_REPLY,
  NOTIFICATION_TRIGGER.NEW_SEASON,
  NOTIFICATION_TRIGGER.NEW_EPISODE,
  NOTIFICATION_TRIGGER.PREMIERE,
  NOTIFICATION_TRIGGER.RELEASE,
  NOTIFICATION_TRIGGER.ON_STREAMING,
] as const;

export const PUSH_FRESH_DAYS = 1;

const PUSH_WAIT_MINUTES = {
  SITE_OPEN_WITHIN: 2,
  THREAD_COOLDOWN: 60,
  RELEASES_SETTLE: 10,
  RELEASES_AT_MOST: 45,
} as const;

const QUIET_HOURS = { FROM: 23, TO: 8 } as const;

interface ReplyCandidate extends PushCandidate {
  reply: PushReply;
}

export interface DuePush {
  news: PushCandidate[];
  notificationIds: string[];
}

function isReply(candidate: PushCandidate): candidate is ReplyCandidate {
  return candidate.reply !== null;
}

function minutesBetween(earlier: Date, later: Date): number {
  return (later.getTime() - earlier.getTime()) / MS_PER_MINUTE;
}

function groupBy<T>(items: readonly T[], keyOf: (item: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups.values()];
}

function newestFirst<T extends PushCandidate>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

function idsOf(candidates: readonly PushCandidate[]): string[] {
  return newestFirst(candidates).map(({ id }) => id);
}

function threadsOf(candidates: readonly ReplyCandidate[]): ReplyCandidate[][] {
  return groupBy(candidates, ({ reply }) => reply.reviewId);
}

function titlesOf(candidates: readonly PushCandidate[]): PushTitle[] {
  const titles = new Map<string, PushTitle>();
  for (const { title } of newestFirst(candidates)) {
    if (!titles.has(title.id)) titles.set(title.id, title);
  }
  return [...titles.values()];
}

function localHour(now: Date, timeZone: string): number {
  return Number(
    new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' }).format(now),
  );
}

function isQuietTime(devices: readonly PushDevice[], now: Date): boolean {
  const lastOpened = devices.reduce((latest, device) =>
    device.lastSeenAt > latest.lastSeenAt ? device : latest,
  );
  const hour = localHour(now, lastOpened.timezone);
  return hour >= QUIET_HOURS.FROM || hour < QUIET_HOURS.TO;
}

function isSiteOpen(devices: readonly PushDevice[], now: Date): boolean {
  return devices.some(
    ({ activeAt }) => minutesBetween(activeAt, now) < PUSH_WAIT_MINUTES.SITE_OPEN_WITHIN,
  );
}

function pendingOf<T extends PushCandidate>(candidates: readonly T[]): T[] {
  return candidates.filter(({ handledAt }) => handledAt === null);
}

function isThreadDue(thread: readonly ReplyCandidate[], waitMinutes: number, now: Date): boolean {
  const pending = pendingOf(thread);
  if (pending.length === 0) return false;
  const isCoolingDown = thread.some(
    ({ handledAt }) =>
      handledAt !== null && minutesBetween(handledAt, now) < PUSH_WAIT_MINUTES.THREAD_COOLDOWN,
  );
  if (isCoolingDown) return false;
  return minutesBetween(oldestOf(pending).createdAt, now) >= waitMinutes;
}

function threadBanner(thread: readonly ReplyCandidate[]): PushBanner {
  const pending = pendingOf(thread);
  const [latest] = newestFirst(pending);
  const shared = {
    title: latest.title,
    reply: latest.reply,
    openReplyId: newestFirst(thread)[thread.length - 1].reply.replyId,
  };
  const actors = new Set(thread.map(({ reply }) => reply.actorId));
  return {
    content:
      thread.length === 1
        ? { kind: PUSH_BANNER.REPLY, ...shared }
        : {
            kind: PUSH_BANNER.THREAD,
            ...shared,
            repliesCount: thread.length,
            othersCount: actors.size - 1,
          },
    notificationIds: idsOf(pending),
    newestAt: latest.createdAt,
  };
}

function repliesBanner(news: readonly ReplyCandidate[]): PushBanner {
  const threads = threadsOf(news);
  if (threads.length === 1) return threadBanner(threads[0]);

  const pending = pendingOf(news);
  return {
    content: {
      kind: PUSH_BANNER.THREADS,
      titles: titlesOf(pending),
      repliesCount: news.length,
    },
    notificationIds: idsOf(pending),
    newestAt: newestOf(pending).createdAt,
  };
}

function releasesBanner(pending: readonly PushCandidate[]): PushBanner {
  const titles = titlesOf(pending);
  return {
    content:
      titles.length === 1
        ? { kind: PUSH_BANNER.RELEASE, title: titles[0], release: releaseOfTitle(pending) }
        : {
            kind: PUSH_BANNER.RELEASES,
            titles,
            hasMovies: titles.some(({ type }) => type === MediaType.MOVIE),
          },
    notificationIds: idsOf(pending),
    newestAt: newestOf(pending).createdAt,
  };
}

function dueReplies(
  candidates: readonly ReplyCandidate[],
  waitMinutes: number,
  now: Date,
): ReplyCandidate[] {
  return threadsOf(candidates)
    .filter((thread) => isThreadDue(thread, waitMinutes, now))
    .flat();
}

function dueReleases(candidates: readonly PushCandidate[], now: Date): PushCandidate[] {
  const pending = pendingOf(candidates);
  if (pending.length === 0) return [];

  const hasSettled =
    minutesBetween(newestOf(pending).createdAt, now) >= PUSH_WAIT_MINUTES.RELEASES_SETTLE;
  const hasWaitedLong =
    minutesBetween(oldestOf(pending).createdAt, now) >= PUSH_WAIT_MINUTES.RELEASES_AT_MOST;
  return hasSettled || hasWaitedLong ? pending : [];
}

export function freshSince(now: Date): Date {
  return addUtcDays(now, -PUSH_FRESH_DAYS);
}

export function planPushes(
  { devices, candidates }: PushRecipient,
  now: Date,
  replyWaitMinutes: number,
): DuePush[] {
  if (devices.length === 0 || isQuietTime(devices, now)) return [];

  const firstDeviceAt = Math.min(...devices.map(({ createdAt }) => createdAt.getTime()));
  const deliverable = candidates.filter(
    ({ createdAt }) => createdAt.getTime() > firstDeviceAt && createdAt > freshSince(now),
  );
  const waitMinutes = isSiteOpen(devices, now) ? replyWaitMinutes : 0;
  const replies = dueReplies(deliverable.filter(isReply), waitMinutes, now);
  const releases = dueReleases(
    deliverable.filter((candidate) => !isReply(candidate)),
    now,
  );
  return [replies, releases]
    .filter((news) => news.length > 0)
    .map((news) => ({ news, notificationIds: idsOf(pendingOf(news)) }));
}

export function bannerOfClaimed({ news }: DuePush, claimedIds: readonly string[]): PushBanner {
  const claimed = new Set(claimedIds);
  const stillNew = pendingOf(news).filter(({ id }) => claimed.has(id));
  const replies = stillNew.filter(isReply);
  if (replies.length === 0) return releasesBanner(stillNew);

  const openThreads = new Set(replies.map(({ reply }) => reply.reviewId));
  return repliesBanner(
    news
      .filter(isReply)
      .filter(({ id, handledAt, reply }) =>
        handledAt === null ? claimed.has(id) : openThreads.has(reply.reviewId),
      ),
  );
}

export function receivesBanner(device: PushDevice, banner: PushBanner): boolean {
  return banner.newestAt > device.createdAt;
}
