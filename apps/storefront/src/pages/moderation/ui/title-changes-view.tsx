'use client';

import { MODERATION_ROUTE } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { EmptyPage } from '@/shared/ui';
import { useRevisionPages } from '../model/revision-queries';
import { ModerationShell } from './moderation-shell';
import { RevisionList, RevisionListSkeleton } from './revision-list';

function TitleChanges({ mediaItemId }: { mediaItemId: string }) {
  const { dict } = useTranslation();
  const pages = useRevisionPages({ filter: 'all', mediaItemId });

  return (
    <RevisionList
      pages={pages}
      empty={<EmptyPage mascot="stamp" {...dict.moderation.titleChanges.empty} />}
    />
  );
}

function useTitleChangesHeader() {
  const { dict } = useTranslation();
  const { title, back } = dict.moderation.titleChanges;
  return { title, backHref: MODERATION_ROUTE, backLabel: back, isBackOnDesktop: true };
}

export function TitleChangesView({ mediaItemId }: { mediaItemId: string }) {
  return (
    <ModerationShell
      section="changes"
      header={useTitleChangesHeader()}
      skeleton={<RevisionListSkeleton />}
    >
      <TitleChanges key={mediaItemId} mediaItemId={mediaItemId} />
    </ModerationShell>
  );
}

export function TitleChangesViewSkeleton() {
  return (
    <ModerationShell
      section="changes"
      header={useTitleChangesHeader()}
      skeleton={<RevisionListSkeleton />}
    >
      <RevisionListSkeleton />
    </ModerationShell>
  );
}
