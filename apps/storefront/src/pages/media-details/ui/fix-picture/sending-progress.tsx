'use client';

import { ProgressBar } from '@heroui/react';
import { interpolate, useTranslation } from '@/shared/i18n';

export function SendingProgress({ percent }: { percent: number }) {
  const { sending } = useTranslation().dict.fixPicture.own;

  return (
    <ProgressBar
      aria-label={interpolate(sending, { percent })}
      value={percent}
      size="sm"
      className="gap-0"
    >
      <ProgressBar.Track>
        <ProgressBar.Fill />
      </ProgressBar.Track>
    </ProgressBar>
  );
}
