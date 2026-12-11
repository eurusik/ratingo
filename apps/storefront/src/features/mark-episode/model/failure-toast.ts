import { toast } from '@heroui/react';

interface Retry {
  label: string;
  onRetry: () => void;
}

const UNTIL_CLOSED = 0;

const openToastByKey = new Map<string, string>();

export function closeFailureToast(key: string): void {
  const toastId = openToastByKey.get(key);
  if (!toastId) return;
  toast.close(toastId);
  openToastByKey.delete(key);
}

export function showFailureToast(key: string, message: string, retry?: Retry): void {
  closeFailureToast(key);
  if (!retry) {
    toast.danger(message);
    return;
  }
  const toastId = toast.danger(message, {
    timeout: UNTIL_CLOSED,
    actionProps: {
      children: retry.label,
      variant: 'tertiary',
      size: 'sm',
      onPress: () => {
        closeFailureToast(key);
        retry.onRetry();
      },
    },
    onClose: () => {
      if (openToastByKey.get(key) === toastId) openToastByKey.delete(key);
    },
  });
  openToastByKey.set(key, toastId);
}
