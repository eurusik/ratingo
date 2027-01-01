'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@ratingo/web-core/auth';
import { beginModeratorGuide, repeatModeratorGuide } from '@/entities/team-role';
import { HOME_ROUTE, MODERATION_ROUTE, MY_ROUTE, isModerationPath } from '@/shared/config';
import {
  navigateForward,
  replaceCurrentVisit,
  useHasOpenOverlay,
  useMountedOnceOpened,
  useOnCalmMoment,
} from '@/shared/lib';
import { scrollToTop } from '@/shared/ui';
import { usePendingWelcome } from '../model/use-pending-welcome';
import { closeWelcomeDialog, openPending, useWelcomeDialog } from '../model/welcome-dialog-state';
import { ModeratorWelcomeDialog } from './preloaded-dialog';

const CALM_MS_BY_ROUTE: Record<string, number> = {
  [HOME_ROUTE]: 1600,
  [MY_ROUTE]: 1600,
  [MODERATION_ROUTE]: 600,
};

export function ModeratorWelcome() {
  const router = useRouter();
  const pathname = usePathname() ?? '';
  const { user, canModerate } = useAuth();
  const { pending, markSeen } = usePendingWelcome();
  const { content, isOpen } = useWelcomeDialog();
  const hasMounted = useMountedOnceOpened(isOpen);
  const calmMs = CALM_MS_BY_ROUTE[pathname];
  const isWaiting = pending !== null && calmMs !== undefined && !isOpen;
  const [isLoaded, setIsLoaded] = useState(false);
  const hasOpenOverlay = useHasOpenOverlay(isWaiting);

  useEffect(() => {
    if (!isWaiting) return;
    ModeratorWelcomeDialog.preload().then(
      () => setIsLoaded(true),
      (error: unknown) => console.warn('Could not load the moderator welcome', { error }),
    );
  }, [isWaiting]);

  const showPending = useCallback(() => {
    if (pending) openPending(pending);
  }, [pending]);
  useOnCalmMoment(isWaiting && isLoaded && !hasOpenOverlay, calmMs ?? 0, showPending);

  if (!hasMounted || !content || !user) return null;

  const dismiss = () => {
    closeWelcomeDialog();
    if (!pending) return;
    if (pending.kind === 'greeting') beginModeratorGuide(user.id);
    markSeen();
  };

  const showStart = () => {
    dismiss();
    if (content.kind !== 'greeting') repeatModeratorGuide(user.id);
    if (pathname === MODERATION_ROUTE) scrollToTop({ movesFocus: false });
    else if (isModerationPath(pathname)) {
      void navigateForward(() => {
        replaceCurrentVisit(MODERATION_ROUTE);
        router.replace(MODERATION_ROUTE);
      });
    } else void navigateForward(() => router.push(MODERATION_ROUTE));
  };

  return (
    <ModeratorWelcomeDialog
      content={content}
      isOpen={isOpen && canModerate}
      onDismiss={dismiss}
      onShowStart={showStart}
    />
  );
}
