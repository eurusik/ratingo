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
  WHILE_SITE_OPEN: 5,
  THREAD_COOLDOWN: 60,
  RELEASES_SETTLE: 10,
  RELEASES_AT_MOST: 45,
} as const;

const QUIET_HOURS = { FROM: 23, TO: 8 } as const;

interface ReplyCandidate extends PushCandidate {
  reply: PushReply;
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

function isThreadDue(thread: readonly ReplyCandidate[], siteOpen: boolean, now: Date): boolean {
  const pending = pendingOf(thread);
  if (pending.length === 0) return false;
  const isCoolingDown = thread.some(
    ({ handledAt }) =>
      handledAt !== null && minutesBetween(handledAt, now) < PUSH_WAIT_MINUTES.THREAD_COOLDOWN,
  );
  if (isCoolingDown) return false;
  const waited = minutesBetween(oldestOf(pending).createdAt, now);
  return !siteOpen || waited >= PUSH_WAIT_MINUTES.WHILE_SITE_OPEN;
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
    notificationIds: newestFirst(pending).map(({ id }) => id),
    newestAt: latest.createdAt,
  };
}

function planReplies(
  candidates: readonly ReplyCandidate[],
  siteOpen: boolean,
  now: Date,
): PushBanner | null {
  const threads = groupBy(candidates, ({ reply }) => reply.reviewId).filter((thread) =>
    isThreadDue(thread, siteOpen, now),
  );
  if (threads.length === 0) return null;
  if (threads.length === 1) return threadBanner(threads[0]);

  const pending = threads.flatMap((thread) => pendingOf(thread));
  return {
    content: {
      kind: PUSH_BANNER.THREADS,
      titles: titlesOf(pending),
      repliesCount: threads.flat().length,
    },
    notificationIds: newestFirst(pending).map(({ id }) => id),
    newestAt: newestOf(pending).createdAt,
  };
}

function planReleases(candidates: readonly PushCandidate[], now: Date): PushBanner | null {
  const pending = pendingOf(candidates);
  if (pending.length === 0) return null;

  const newestAt = newestOf(pending).createdAt;
  const hasSettled = minutesBetween(newestAt, now) >= PUSH_WAIT_MINUTES.RELEASES_SETTLE;
  const hasWaitedLong =
    minutesBetween(oldestOf(pending).createdAt, now) >= PUSH_WAIT_MINUTES.RELEASES_AT_MOST;
  if (!hasSettled && !hasWaitedLong) return null;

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
    notificationIds: newestFirst(pending).map(({ id }) => id),
    newestAt,
  };
}

export function freshSince(now: Date): Date {
  return addUtcDays(now, -PUSH_FRESH_DAYS);
}

export function planPushBanners({ devices, candidates }: PushRecipient, now: Date): PushBanner[] {
  if (devices.length === 0 || isQuietTime(devices, now)) return [];

  const firstDeviceAt = Math.min(...devices.map(({ createdAt }) => createdAt.getTime()));
  const deliverable = candidates.filter(
    ({ createdAt }) => createdAt.getTime() > firstDeviceAt && createdAt > freshSince(now),
  );
  const banners = [
    planReplies(deliverable.filter(isReply), isSiteOpen(devices, now), now),
    planReleases(
      deliverable.filter((candidate) => !isReply(candidate)),
      now,
    ),
  ];
  return banners.filter((banner): banner is PushBanner => banner !== null);
}

export function receivesBanner(device: PushDevice, banner: PushBanner): boolean {
  return banner.newestAt > device.createdAt;
}
