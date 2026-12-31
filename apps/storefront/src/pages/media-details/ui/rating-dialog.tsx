'use client';

import { useEffect, useState, type ReactElement } from 'react';
import { Skeleton } from '@heroui/react';
import type { MediaType } from '@/shared/api';
import { useSignedInAction } from '@/shared/auth';
import { useTranslation } from '@/shared/i18n';
import { createPreloadedComponent, preloadWhenIdle, useCloseOnHide } from '@/shared/lib';
import { ResponsiveDialog, SheetAction } from '@/shared/ui';
import { registerRatingOpener } from '../model/rating-request';
import type { MediaRating } from '../model/use-rate-media';

const RatingPanel = createPreloadedComponent(
  () => import('./rating-panel').then((module) => module.RatingPanel),
  <Skeleton className="h-90 w-full rounded-3xl" />,
);

interface RatingDialogProps {
  mediaItemId: string;
  type: MediaType;
  title: string;
  rating: MediaRating;
  trigger: ReactElement<{ onPress?: () => void }>;
}

export function RatingDialog({ mediaItemId, type, title, rating, trigger }: RatingDialogProps) {
  const { dict } = useTranslation();
  const runSignedIn = useSignedInAction();
  const [isOpen, setIsOpen] = useState(false);
  useCloseOnHide(setIsOpen);
  useEffect(() => preloadWhenIdle(RatingPanel.preload), []);
  useEffect(() => registerRatingOpener(mediaItemId, () => setIsOpen(true)), [mediaItemId]);
  const heading = dict.details.rate.title[type];
  const close = () => setIsOpen(false);
  const changeOpen = (next: boolean) => {
    if (next) runSignedIn(() => setIsOpen(true));
    else close();
  };

  return (
    <ResponsiveDialog
      trigger={trigger}
      isOpen={isOpen}
      onOpenChange={changeOpen}
      title={heading}
      footer={<SheetAction onPress={close}>{dict.details.rate.done}</SheetAction>}
    >
      <RatingPanel type={type} title={title} rating={rating} onDone={close} />
    </ResponsiveDialog>
  );
}
