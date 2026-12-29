'use client';

import { Button } from '@heroui/react';
import { interpolate, useTranslation } from '@/shared/i18n';
import { Mascot } from '@/shared/ui';
import type { TitleImport } from '../model/use-title-import';
import { MediaPoster } from './media-poster';

interface ImportProgressProps {
  titleImport: TitleImport;
  backLabel: string;
  onRetry: () => void;
  onBack: () => void;
}

export function ImportProgress({ titleImport, backLabel, onRetry, onBack }: ImportProgressProps) {
  const { dict } = useTranslation();
  const { title, hasFailed } = titleImport;

  return (
    <div className="flex flex-col items-center gap-4 py-10 text-center">
      {hasFailed ? (
        <>
          <MediaPoster type={title.type} posterUrl={title.posterUrl} />
          <p role="alert" className="text-base text-danger">
            {interpolate(dict.titleImport.failed, { title: title.title })}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" onPress={onBack}>
              {backLabel}
            </Button>
            <Button onPress={onRetry}>{dict.common.retry}</Button>
          </div>
        </>
      ) : (
        <div className="flex flex-col items-center gap-3">
          <Mascot pose="hurry" className="w-44 md:w-52" />
          <div role="status" className="flex flex-col items-center gap-3">
            <p className="text-lg font-semibold">{dict.titleImport.preparing}</p>
            <p className="text-sm text-muted">
              {interpolate(dict.titleImport.preparingHint, { title: title.title })}
            </p>
          </div>
          <Button variant="ghost" className="phone-tap-target" onPress={onBack}>
            {dict.titleImport.cancel}
          </Button>
        </div>
      )}
    </div>
  );
}
