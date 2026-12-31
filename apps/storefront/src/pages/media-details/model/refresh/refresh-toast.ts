import { toast } from '@heroui/react';
import type { MediaType } from '@/shared/api';
import type { Dictionary } from '@/shared/i18n';
import type { RefreshOutcome } from './follow-refresh';
import type { PageUpdate } from './refreshed-pages';

const LONG_WAIT_MS = 10_000;
const RESULT_TIMEOUT_MS = 6000;

export interface RefreshedTitle {
  mediaItemId: string;
  type: MediaType;
  title: string;
}

export interface RefreshTexts {
  copy: Dictionary['refreshTitle'];
  lostAccess: string;
}

interface ToastOptions {
  texts: RefreshTexts;
  title: RefreshedTitle;
  onRetry: () => void;
}

export interface RefreshToast {
  showProgress: () => void;
  showUpdate: (update: PageUpdate) => void;
  showProblem: (outcome: Exclude<RefreshOutcome, 'updated'>) => void;
}

export function openRefreshToast({
  texts: { copy, lostAccess },
  title,
  onRetry,
}: ToastOptions): RefreshToast {
  let toastId = '';
  let isShown = false;
  let isLong = false;

  const onClose = () => {
    isShown = false;
  };
  const progress = () => ({
    description: isLong ? copy.longWait : undefined,
    isLoading: true,
    timeout: 0,
    onClose,
  });
  const showProgress = () => {
    if (isShown) return;
    isShown = true;
    toastId = toast(copy.running, progress());
  };
  const longWait = setTimeout(() => {
    isLong = true;
    if (isShown) toastId = toast.update(toastId, copy.running, progress());
  }, LONG_WAIT_MS);
  const settle = (message: string, options?: Parameters<typeof toast>[1]) => {
    clearTimeout(longWait);
    const settled = { timeout: RESULT_TIMEOUT_MS, onClose: undefined, ...options };
    toastId = isShown ? toast.update(toastId, message, settled) : toast(message, settled);
  };

  showProgress();

  return {
    showProgress,
    showUpdate: (update) => {
      if (update.kind === 'same') return settle(copy.same);
      settle(copy.updated, {
        variant: 'success',
        description: update.kind === 'left' ? title.title : update.summary,
      });
    },
    showProblem: (outcome) => {
      if (outcome === 'no_access') {
        return settle(copy.failed, { variant: 'danger', description: lostAccess });
      }
      if (outcome === 'not_on_source') {
        return settle(copy.gone[title.type], { variant: 'warning', description: copy.kept });
      }
      settle(copy.failed, {
        variant: 'danger',
        description: copy.kept,
        actionProps: {
          children: copy.retry,
          variant: 'tertiary',
          size: 'sm',
          onPress: () => {
            toast.close(toastId);
            onRetry();
          },
        },
      });
    },
  };
}
