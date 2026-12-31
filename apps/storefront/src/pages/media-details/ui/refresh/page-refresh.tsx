'use client';

import {
  createContext,
  startTransition,
  use,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useRouter } from 'next/navigation';
import { changesBetween, summaryOf } from '@/pages/media-details/model/refresh/page-changes';
import type { PageSnapshot } from '@/pages/media-details/model/refresh/page-snapshot';
import {
  onTitleRefreshed,
  type PageUpdate,
} from '@/pages/media-details/model/refresh/refreshed-pages';
import { useTranslation } from '@/shared/i18n';

const ARRIVAL_MS = 1000;

const RefreshArrivalContext = createContext(false);

export function useIsRefreshArriving(): boolean {
  return use(RefreshArrivalContext);
}

interface PendingUpdate {
  before: PageSnapshot;
  resolve: (update: PageUpdate) => void;
}

interface PageRefreshProps {
  mediaItemId: string;
  snapshot: PageSnapshot;
  children: ReactNode;
}

export function PageRefresh({ mediaItemId, snapshot, children }: PageRefreshProps) {
  const router = useRouter();
  const { dict, locale } = useTranslation();
  const [turn, setTurn] = useState(0);
  const [isArriving, setIsArriving] = useState(false);
  const shown = useRef(snapshot);
  const pending = useRef<PendingUpdate | null>(null);

  const updatePage = useCallback(
    () =>
      new Promise<PageUpdate>((resolve) => {
        pending.current = { before: shown.current, resolve };
        startTransition(() => {
          setTurn((last) => last + 1);
          setIsArriving(true);
          router.refresh();
        });
      }),
    [router],
  );

  useEffect(() => {
    const stopListening = onTitleRefreshed(mediaItemId, updatePage);
    return () => {
      stopListening();
      pending.current?.resolve({ kind: 'left' });
      pending.current = null;
    };
  }, [mediaItemId, updatePage]);

  useEffect(() => {
    shown.current = snapshot;
  }, [snapshot]);

  useEffect(() => {
    if (!pending.current) return;
    const { before, resolve } = pending.current;
    pending.current = null;
    const changes = changesBetween(before, shown.current);
    resolve(
      changes ? { kind: 'changed', summary: summaryOf(changes, dict, locale) } : { kind: 'same' },
    );
  }, [dict, locale, turn]);

  useEffect(() => {
    if (!isArriving) return;
    const timer = setTimeout(() => setIsArriving(false), ARRIVAL_MS);
    return () => clearTimeout(timer);
  }, [isArriving]);

  return <RefreshArrivalContext value={isArriving}>{children}</RefreshArrivalContext>;
}
