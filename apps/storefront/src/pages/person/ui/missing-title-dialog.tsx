'use client';

import { useState, type ReactNode } from 'react';
import { ImportProgress } from '@/entities/media';
import { useTranslation } from '@/shared/i18n';
import { ResponsiveDialog } from '@/shared/ui';
import { MissingTitleOpenerContext } from '../model/missing-title-opener';
import { useOpenMissingTitle } from '../model/use-open-missing-title';

export function MissingTitleDialog({ children }: { children: ReactNode }) {
  const { dict } = useTranslation();
  const { open, titleImport, cancel } = useOpenMissingTitle();
  const [shownImport, setShownImport] = useState(titleImport);
  if (titleImport && titleImport !== shownImport) setShownImport(titleImport);

  return (
    <MissingTitleOpenerContext value={open}>
      {children}
      <ResponsiveDialog
        isOpen={titleImport !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) cancel();
        }}
        title={shownImport?.title.title ?? dict.titleImport.preparing}
        isHeaderless
      >
        {shownImport ? (
          <ImportProgress
            titleImport={shownImport}
            backLabel={dict.common.close}
            onRetry={() => open(shownImport.title)}
            onBack={cancel}
          />
        ) : null}
      </ResponsiveDialog>
    </MissingTitleOpenerContext>
  );
}
