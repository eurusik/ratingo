'use client';

import { useContext, useEffect, useEffectEvent, useId, useLayoutEffect, useState } from 'react';
import { OverlayTriggerStateContext } from 'react-aria-components';
import { handleBackEntry, isBackShownByBrowser, keepBackEntries } from './back-entries';
import { leaveEdgeSwipesToSystem } from './system-swipe';

interface CloseWatcherInstance {
  onclose: (() => void) | null;
  destroy(): void;
}

type CloseWatcherConstructor = new () => CloseWatcherInstance;

function findCloseWatcher(): CloseWatcherConstructor | undefined {
  return (globalThis as { CloseWatcher?: CloseWatcherConstructor }).CloseWatcher;
}

interface DismissOnSystemBackProps {
  onBack?: () => void;
  backSteps?: number;
  onClosingShown?: () => void;
}

export function DismissOnSystemBack({
  onBack,
  backSteps = 0,
  onClosingShown,
}: DismissOnSystemBackProps) {
  const overlay = useContext(OverlayTriggerStateContext);
  const isOpen = overlay?.isOpen ?? false;
  const id = useId();
  const [handledBacks, setHandledBacks] = useState(0);
  const goBack = useEffectEvent(() => {
    setHandledBacks((count) => count + 1);
    if (onBack) onBack();
    else overlay?.close();
  });

  useEffect(() => {
    const CloseWatcher = findCloseWatcher();
    if (!isOpen || !CloseWatcher) return;

    const watcher = new CloseWatcher();
    watcher.onclose = () => goBack();
    return () => watcher.destroy();
  }, [isOpen, handledBacks]);

  useEffect(() => {
    if (!isOpen) return;
    return handleBackEntry(() => goBack());
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    return leaveEdgeSwipesToSystem();
  }, [isOpen]);

  const reportShownClosing = useEffectEvent(() => {
    if (isBackShownByBrowser()) onClosingShown?.();
  });

  useLayoutEffect(() => {
    if (!isOpen) return;
    return () => reportShownClosing();
  }, [isOpen]);

  useLayoutEffect(() => {
    if (!isOpen || backSteps === 0) return;
    return keepBackEntries(id, backSteps);
  }, [id, isOpen, backSteps]);

  return null;
}
