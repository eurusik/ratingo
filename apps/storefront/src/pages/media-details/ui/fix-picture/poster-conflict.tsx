'use client';

import {
  ConflictActions,
  ConflictHeading,
  PictureCard,
  PicturePair,
  useSiteValueLabel,
} from '@/entities/fix';
import type { FixablePicture, TitleImage } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';

interface PosterConflictProps {
  current: FixablePicture;
  currentLanguage: string | null;
  picked: TitleImage;
  error: string | null;
  isPublishing: boolean;
  isDisabled: boolean;
  onPublish: () => void;
  onKeepSite: () => void;
  onPickAnother: () => void;
}

export function PosterConflict({
  current,
  currentLanguage,
  picked,
  error,
  isPublishing,
  isDisabled,
  onPublish,
  onKeepSite,
  onPickAnother,
}: PosterConflictProps) {
  const { dict } = useTranslation();
  const copy = dict.fixPicture.conflict;
  const siteLabel = useSiteValueLabel();

  return (
    <>
      <ConflictHeading title={copy.title} text={copy.text} />
      <PicturePair kind="poster">
        <PictureCard
          kind="poster"
          label={siteLabel(current.changedBy)}
          picture={current.image && { image: current.image, language: currentLanguage }}
          emptyText={copy.none}
        />
        <PictureCard
          kind="poster"
          label={copy.mine.poster}
          tone="accent"
          picture={picked}
          emptyText=""
        />
      </PicturePair>
      <ConflictActions
        retryLabel={copy.pickAnother}
        isPublishing={isPublishing}
        isDisabled={isDisabled}
        error={error}
        onPublish={onPublish}
        onKeepSite={onKeepSite}
        onRetry={onPickAnother}
      />
    </>
  );
}
