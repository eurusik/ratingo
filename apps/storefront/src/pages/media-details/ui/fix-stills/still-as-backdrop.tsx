'use client';

import { useEffect, useEffectEvent, useState } from 'react';
import { toast } from '@heroui/react';
import { useFixContext, type FixPlace, type OfferUndo } from '@/entities/fix';
import { tmdbImageUrl } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import type { BackdropPicture } from '@/pages/media-details/model/fix-backdrop/backdrop-plan';
import { FixBackdropDialog } from '../fix-backdrop/preloaded-dialog';
import { usePageHero } from '../page-hero-context';

function toBackdropPicture(path: string): BackdropPicture {
  const small = tmdbImageUrl(path, 'w300');
  return {
    path,
    image: {
      thumb: small,
      small,
      medium: tmdbImageUrl(path, 'w780'),
      large: tmdbImageUrl(path, 'w1280'),
      original: tmdbImageUrl(path, 'w1920'),
    },
  };
}

interface StillAsBackdropProps {
  place: FixPlace;
  path: string;
  isOpen: boolean;
  offerUndo: OfferUndo;
  onClose: () => void;
}

export function StillAsBackdrop({ place, path, isOpen, offerUndo, onClose }: StillAsBackdropProps) {
  const { dict } = useTranslation();
  const hero = usePageHero();
  const context = useFixContext(place);
  const [firstPick] = useState(() => toBackdropPicture(path));
  const hasFailed = isOpen && context.isError && !context.data;
  const giveUp = useEffectEvent(() => {
    toast.danger(dict.fixStills.backdropFailed);
    onClose();
  });

  useEffect(() => {
    if (hasFailed) giveUp();
  }, [hasFailed]);

  return (
    <FixBackdropDialog
      place={place}
      context={context}
      hero={hero}
      firstPick={firstPick}
      isOpen={isOpen && context.data !== undefined}
      onPublished={(published, isFirstEver) => {
        onClose();
        offerUndo(published, { isFirstEver });
      }}
      onBack={onClose}
      onClose={onClose}
    />
  );
}
