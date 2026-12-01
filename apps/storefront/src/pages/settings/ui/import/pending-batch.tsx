'use client';

import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Alert } from '@heroui/react';
import { LIBRARY_QUERY_KEY } from '@/entities/library';
import { formatCount, interpolate, useTranslation } from '@/shared/i18n';
import type { MediaImportResult } from '@/shared/api';
import type { ImportProgress } from '@/pages/settings/model/import/import-batches';
import { ProgressCard } from './progress-card';
import { StopButton } from './stop-button';

type PendingSummary = NonNullable<MediaImportResult['pendingBatch']>;

const FINISHED_COPY = {
  running: undefined,
  unknown: undefined,
  completed: 'completed',
  cancelled: 'cancelled',
} as const;

interface PendingBatchProps {
  pending: PendingSummary;
  progress: ImportProgress;
}

function useFinishedMessage(progress: ImportProgress): string | undefined {
  const { dict, locale } = useTranslation();
  const copy = dict.settings.import.pending;
  const finished = FINISHED_COPY[progress.outcome];
  if (!finished) return undefined;
  if (finished === 'completed' && progress.failed > 0) {
    return interpolate(copy.completedPartial, {
      titles: formatCount(progress.failed, dict.settings.import.titles, locale),
    });
  }
  return copy[finished];
}

export function PendingBatch({ pending, progress }: PendingBatchProps) {
  const { dict } = useTranslation();
  const copy = dict.settings.import.pending;
  const finished = FINISHED_COPY[progress.outcome];
  const message = useFinishedMessage(progress);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (finished) void queryClient.invalidateQueries({ queryKey: LIBRARY_QUERY_KEY });
  }, [finished, queryClient]);

  return (
    <div className="contents">
      <p role="status" className="sr-only">
        {message ?? ''}
      </p>
      {finished ? (
        <Alert status={finished === 'completed' ? 'success' : 'default'} className="rounded-2xl">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>{message}</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}
      {progress.outcome === 'running' ? (
        <ProgressCard
          title={interpolate(copy.title, { count: progress.total })}
          done={progress.done}
          total={progress.total}
          text={copy.text}
          actions={<StopButton batchIds={pending.batchIds ?? [pending.batchId]} />}
        />
      ) : null}
    </div>
  );
}
