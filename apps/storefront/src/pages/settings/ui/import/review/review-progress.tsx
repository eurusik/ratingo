'use client';

import { Button, ProgressBar } from '@heroui/react';
import { useId } from 'react';
import { interpolate, useTranslation } from '@/shared/i18n';

interface ReviewProgressProps {
  label?: string;
  reviewed: number;
  total: number;
  onShowAll: () => void;
}

export function ReviewProgress({ label, reviewed, total, onShowAll }: ReviewProgressProps) {
  const { dict } = useTranslation();
  const labelId = useId();

  return (
    <div className="flex flex-col gap-2">
      <ProgressBar
        aria-labelledby={labelId}
        value={reviewed}
        maxValue={Math.max(total, 1)}
        size="sm"
      >
        <ProgressBar.Track>
          <ProgressBar.Fill />
        </ProgressBar.Track>
      </ProgressBar>
      <div className="flex items-center justify-between gap-3 md:justify-end">
        <p id={labelId} className="text-[13px] font-semibold text-muted tabular-nums md:sr-only">
          {label}
        </p>
        <Button
          variant="ghost"
          size="sm"
          onPress={onShowAll}
          className="h-11 rounded-full px-2 text-[13px] font-semibold text-accent md:h-9 md:text-sm"
        >
          {interpolate(dict.settings.import.review.all, { count: total })}
        </Button>
      </div>
    </div>
  );
}
