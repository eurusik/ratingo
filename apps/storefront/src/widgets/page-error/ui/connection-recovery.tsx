'use client';

import type { ReactNode } from 'react';
import { Button } from '@heroui/react';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { useTranslation } from '@/shared/i18n';
import { ERROR_STATE_ACTION, ErrorState } from '@/shared/ui';
import { useHasBrowserHistory, useReloadWhenOnline } from '../model/use-connection-recovery';

function BackButton() {
  const { dict } = useTranslation();
  const hasHistory = useHasBrowserHistory();

  if (!hasHistory) return null;

  return (
    <Button
      variant="secondary"
      size="lg"
      className={`${ERROR_STATE_ACTION} text-foreground`}
      onPress={() => window.history.back()}
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      {dict.offline.back}
    </Button>
  );
}

interface ConnectionRecoveryProps {
  secondaryAction?: ReactNode;
}

export function ConnectionRecovery({ secondaryAction = <BackButton /> }: ConnectionRecoveryProps) {
  const { dict } = useTranslation();
  const reconnected = useReloadWhenOnline();
  const text = dict.offline;

  return (
    <ErrorState
      mascot="offline"
      title={reconnected ? text.restoredTitle : text.title}
      text={reconnected ? text.restoredDescription : text.description}
      announce="status"
      actions={
        <div className="contents inert:invisible" inert={reconnected}>
          <Button size="lg" className={ERROR_STATE_ACTION} onPress={() => window.location.reload()}>
            <RefreshCw aria-hidden="true" className="size-4" />
            {text.reload}
          </Button>
          {secondaryAction}
        </div>
      }
    />
  );
}
