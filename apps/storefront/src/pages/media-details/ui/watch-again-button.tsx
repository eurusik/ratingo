'use client';

import { Button } from '@heroui/react';
import { Check } from 'lucide-react';
import { useTranslation } from '@/shared/i18n';
import { ACTION_PILL } from '@/shared/ui';
import type { ActionMedia } from '../model/action-media';
import { useWatchMovieAgain } from './use-watch-movie-again';

export function WatchAgainButton({ media }: { media: ActionMedia }) {
  const { dict } = useTranslation();
  const watchAgain = useWatchMovieAgain(media);

  return (
    <Button variant="primary" onPress={watchAgain} className={`${ACTION_PILL} w-full md:w-auto`}>
      <Check aria-hidden className="size-5 shrink-0" />
      <span className="truncate">{dict.saveToLibrary.watchedAgain}</span>
    </Button>
  );
}
