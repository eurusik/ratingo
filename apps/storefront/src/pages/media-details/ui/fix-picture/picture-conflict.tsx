'use client';

import {
  ConflictActions,
  ConflictHeading,
  PictureCard,
  PicturePair,
  useSiteValueLabel,
} from '@/entities/fix';
import type { FixablePicture, ImageKind, TitleImage } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';

interface PictureConflictProps {
  kind: ImageKind;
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

export function PictureConflict({
  kind,
  current,
  currentLanguage,
  picked,
  error,
  isPublishing,
  isDisabled,
  onPublish,
  onKeepSite,
  onPickAnother,
}: PictureConflictProps) {
  const { dict } = useTranslation();
  const copy = dict.fixPicture.conflict;
  const siteLabel = useSiteValueLabel();

  return (
    <>
      <ConflictHeading title={copy.title[kind]} text={copy.text} />
      <PicturePair kind={kind}>
        <PictureCard
          kind={kind}
          label={siteLabel(current.changedBy)}
          picture={current.image && { image: current.image, language: currentLanguage }}
          emptyText={copy.none}
        />
        <PictureCard
          kind={kind}
          label={copy.mine[kind]}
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
