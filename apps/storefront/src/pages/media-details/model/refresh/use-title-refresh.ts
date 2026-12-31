'use client';

import { useRefreshSite } from '@/entities/fix';
import { useModeratorRequest, type ModeratorRequest } from '@/shared/auth';
import { useTranslation } from '@/shared/i18n';
import { followRefresh } from './follow-refresh';
import { openRefreshToast, type RefreshedTitle, type RefreshTexts } from './refresh-toast';
import { showRefreshed } from './refreshed-pages';
import { beginRefresh, endRefresh, progressOf, useIsRefreshing } from './running-refreshes';

interface RefreshTools {
  texts: RefreshTexts;
  asModerator: ModeratorRequest;
  refreshSite: () => void;
}

async function refreshTitle(title: RefreshedTitle, tools: RefreshTools): Promise<void> {
  const { mediaItemId } = title;
  const showProgress = progressOf(mediaItemId);
  if (showProgress) return showProgress();

  const notice = openRefreshToast({
    texts: tools.texts,
    title,
    onRetry: () => void refreshTitle(title, tools),
  });
  beginRefresh(mediaItemId, notice.showProgress);
  try {
    const outcome = navigator.onLine
      ? await followRefresh(mediaItemId, tools.asModerator)
      : 'failed';
    if (outcome !== 'updated') return notice.showProblem(outcome);
    tools.refreshSite();
    notice.showUpdate(await showRefreshed(mediaItemId));
  } finally {
    endRefresh(mediaItemId);
  }
}

export function useTitleRefresh(title: RefreshedTitle) {
  const { dict } = useTranslation();
  const asModerator = useModeratorRequest();
  const refreshSite = useRefreshSite();
  const texts = { copy: dict.refreshTitle, lostAccess: dict.fixText.lostAccess.title };

  return {
    isRefreshing: useIsRefreshing(title.mediaItemId),
    refresh: () => void refreshTitle(title, { texts, asModerator, refreshSite }),
  };
}
