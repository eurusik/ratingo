'use client';

import { useCallback, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { ImportProgress, useTitleImport, type ImportingTitle } from '@/entities/media';
import { HOME_ROUTE, mediaRoute } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { navigateBack, navigateForward, replaceCurrentVisit } from '@/shared/lib';
import type { PendingTitle as PendingTitleData } from '../api/resolve-missing-title';

export function PendingTitle({ title }: { title: PendingTitleData }) {
  const router = useRouter();
  const { dict } = useTranslation();
  const { titleImport, start } = useTitleImport<ImportingTitle>();
  const importing = useMemo<ImportingTitle>(
    () => ({ type: title.type, title: title.title }),
    [title.type, title.title],
  );

  const importTitle = useCallback(() => {
    start(importing, title.tmdbId, (slug) => {
      if (slug === title.slug) {
        router.refresh();
        return;
      }
      const importedRoute = mediaRoute(title.type, slug);
      void navigateForward(() => {
        replaceCurrentVisit(importedRoute);
        router.replace(importedRoute);
      });
    });
  }, [importing, router, start, title.slug, title.tmdbId, title.type]);

  useEffect(importTitle, [importTitle]);

  return (
    <div className="mx-auto w-full max-w-md px-4">
      <h1 className="sr-only">{title.title}</h1>
      <ImportProgress
        titleImport={titleImport ?? { title: importing, hasFailed: false }}
        backLabel={dict.common.toHome}
        onRetry={importTitle}
        onBack={() => void navigateBack(router, HOME_ROUTE, { returnsOnlyToFallback: true })}
      />
    </div>
  );
}
