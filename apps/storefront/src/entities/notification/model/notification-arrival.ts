import type { UnreadSummary } from '@/shared/api';

type Listener = () => void;

const BEFORE_ANY_NOTIFICATION = 0;

const listeners = new Set<Listener>();
let seenUntil: number | null = null;
let isWaiting = false;
let openCenters = 0;

function setWaiting(next: boolean): void {
  if (isWaiting === next) return;
  isWaiting = next;
  for (const listener of listeners) listener();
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
  observe({ unreadCount, latestUnreadAt }: UnreadSummary): boolean {
    const latest = timeOf(latestUnreadAt);
    const hasArrived = seenUntil !== null && latest > seenUntil;
    raiseSeenUntil(latest);
    if (unreadCount === 0) setWaiting(false);
    else if (hasArrived && openCenters === 0) setWaiting(true);
    return hasArrived;
  },
  markSeen(createdAt: string): void {
    raiseSeenUntil(timeOf(createdAt));
  },
  openCenter(): () => void {
    openCenters += 1;
    setWaiting(false);
    return () => {
      openCenters -= 1;
    };
  },
  take(): boolean {
    const wasWaiting = isWaiting;
    setWaiting(false);
    return wasWaiting;
  },
  forget(): void {
    seenUntil = null;
    setWaiting(false);
  },
};
