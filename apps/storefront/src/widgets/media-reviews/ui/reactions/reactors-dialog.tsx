'use client';

import type { ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { Popover } from '@heroui/react';
import type { ReactionState } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { Sheet } from '@/shared/ui';
import { useLastShown } from '@/widgets/media-reviews/lib/use-last-shown';
import type { ReactionSubject } from '@/widgets/media-reviews/model/reactions/reaction-subject';
import { EVERY_REACTION, type ReactorsTab } from './reactors-tab';
import { ReactorsSkeleton } from './reactors-skeleton';

const LOADING_ROWS = 4;

function LoadingPanel() {
  const { dict } = useTranslation();
  return <ReactorsSkeleton label={dict.common.loading} rows={LOADING_ROWS} />;
}

const ReactorsPanel = dynamic(
  () => import('./reactors-panel').then((module) => module.ReactorsPanel),
  { ssr: false, loading: LoadingPanel },
);

interface ReactorsDialogProps {
  trigger: ReactNode;
  isDesktop: boolean;
  subject: ReactionSubject;
  state: ReactionState;
  tab: ReactorsTab | null;
  onTabChange: (tab: ReactorsTab | null) => void;
}

export function ReactorsDialog({
  trigger,
  isDesktop,
  subject,
  state,
  tab,
  onTabChange,
}: ReactorsDialogProps) {
  const { dict } = useTranslation();
  const isOpen = tab !== null;
  const shownTab = useLastShown(tab);
  const changeOpen = (next: boolean) => onTabChange(next ? EVERY_REACTION : null);
  const panel = shownTab ? (
    <ReactorsPanel subject={subject} state={state} initialTab={shownTab} />
  ) : null;

  return (
    <>
      <Popover isOpen={isOpen && isDesktop} onOpenChange={changeOpen}>
        {trigger}
        <Popover.Content placement="bottom start" className="w-80">
          <Popover.Dialog
            aria-label={dict.reviews.reactions.who}
            className="max-h-90 overflow-y-auto overscroll-contain"
          >
            {panel}
          </Popover.Dialog>
        </Popover.Content>
      </Popover>
      {isDesktop ? null : (
        <Sheet isOpen={isOpen} onOpenChange={changeOpen} title={dict.reviews.reactions.who}>
          {panel}
        </Sheet>
      )}
    </>
  );
}
