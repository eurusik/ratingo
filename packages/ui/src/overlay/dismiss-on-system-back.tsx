'use client';

import { useContext, useEffect, useEffectEvent, useState } from 'react';
import { OverlayTriggerStateContext } from 'react-aria-components';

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
}

export function DismissOnSystemBack({ onBack }: DismissOnSystemBackProps) {
  const overlay = useContext(OverlayTriggerStateContext);
  const isOpen = overlay?.isOpen ?? false;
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

  return null;
}
