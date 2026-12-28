import type { ReactNode } from 'react';
import { toast } from '@heroui/react';
import { track } from '../analytics/track';

const openToastByKey = new Map<string, string>();
const listenersByKey = new Map<string, Set<() => void>>();

interface UndoToast {
  key: string;
  message: string;
  description?: ReactNode;
  undoLabel: string;
  timeout?: number;
  onUndo: () => void;
  onKept?: () => void;
}

export function showUndoToast({
  key,
  message,
  description,
  undoLabel,
  timeout,
  onUndo,
  onKept,
}: UndoToast): void {
  closeUndoToast(key);

  let isUndone = false;
  const toastId = toast(message, {
    description,
    ...(timeout === undefined ? {} : { timeout }),
    actionProps: {
      children: undoLabel,
      variant: 'tertiary',
      size: 'sm',
      onPress: () => {
        if (isUndone) return;
        isUndone = true;
        toast.close(toastId);
        track('undo', {});
        onUndo();
      },
    },
    onClose: () => {
      if (openToastByKey.get(key) === toastId) openToastByKey.delete(key);
      if (!isUndone) onKept?.();
    },
  });
  openToastByKey.set(key, toastId);
}

export function closeUndoToast(key: string): void {
  listenersByKey.get(key)?.forEach((listener) => listener());
  const toastId = openToastByKey.get(key);
  if (!toastId) return;
  toast.close(toastId);
  openToastByKey.delete(key);
}

export function dismissUndoToasts(): void {
  openToastByKey.forEach((toastId) => toast.close(toastId));
}

export function onUndoOutdated(key: string, listener: () => void): () => void {
  const listeners = listenersByKey.get(key) ?? new Set();
  listeners.add(listener);
  listenersByKey.set(key, listeners);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) listenersByKey.delete(key);
  };
}
