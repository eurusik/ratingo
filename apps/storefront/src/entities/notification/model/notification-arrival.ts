import type { CachedUnreadSummary } from './unread-summary-query';

type Listener = () => void;

const BEFORE_ANY_NOTIFICATION = 0;

const listeners = new Set<Listener>();
let seenUntil: number | null = null;
let knownCount = 0;
let isWaiting = false;
let openCenters = 0;

function notify(): void {
  for (const listener of listeners) listener();
}

function setWaiting(next: boolean): void {
  if (isWaiting === next) return;
  isWaiting = next;
  notify();
}

function timeOf(createdAt: string | null | undefined): number {
  return createdAt ? Date.parse(createdAt) : BEFORE_ANY_NOTIFICATION;
}

function raiseSeenUntil(time: number): void {
  seenUntil = Math.max(seenUntil ?? BEFORE_ANY_NOTIFICATION, time);
}

export const notificationArrival = {
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  isWaiting: (): boolean => isWaiting,
  isCenterOpen: (): boolean => openCenters > 0,
  observe({ unreadCount, latestUnreadAt, countOnServer }: CachedUnreadSummary): boolean {
    const latest = timeOf(latestUnreadAt);
    const hasArrived = seenUntil !== null && (latest > seenUntil || countOnServer > knownCount);
    raiseSeenUntil(latest);
    knownCount = countOnServer;
    if (unreadCount === 0) setWaiting(false);
    else if (hasArrived && openCenters === 0) setWaiting(true);
    return hasArrived;
  },
  markSeen(latestUnreadAt: string | null | undefined, unreadCount: number): void {
    raiseSeenUntil(timeOf(latestUnreadAt));
    knownCount = Math.max(knownCount, unreadCount);
  },
  openCenter(): () => void {
    openCenters += 1;
    isWaiting = false;
    notify();
    return () => {
      openCenters -= 1;
      notify();
    };
  },
  take(): boolean {
    const wasWaiting = isWaiting;
    setWaiting(false);
    return wasWaiting;
  },
  forget(): void {
    seenUntil = null;
    knownCount = 0;
    setWaiting(false);
  },
};
