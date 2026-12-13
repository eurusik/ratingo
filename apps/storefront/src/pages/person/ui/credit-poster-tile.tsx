'use client';

import { memo } from 'react';
import { PosterTile, type PosterLoadPriority } from '@/entities/media';
import { SaveButton } from '@/features/save-to-library';
import type { CreditGroup } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import type { CreditTile } from '../model/person-credits';
import { MissingCreditTile } from './missing-credit-tile';

interface CreditPosterTileProps {
  tile: CreditTile;
  loadPriority?: PosterLoadPriority;
  isCompact?: boolean;
  group?: CreditGroup;
}

export const CreditPosterTile = memo(function CreditPosterTile({
  tile,
  loadPriority,
  isCompact,
  group,
}: CreditPosterTileProps) {
  const { dict } = useTranslation();
  const isEpisodic = group !== undefined && tile.credit.episodicGroups.includes(group);
  if (tile.kind === 'missing') {
    return (
      <MissingCreditTile
        credit={tile.credit}
        title={tile.title}
        posterSize="grid"
        loadPriority={loadPriority}
        isEpisodic={isEpisodic}
      />
    );
  }
  return (
    <PosterTile
      media={tile.media}
      loadPriority={loadPriority}
      isCompact={isCompact}
      note={isEpisodic ? dict.personPage.episodic : undefined}
      actions={<SaveButton media={tile.media} tone="overlay" />}
    />
  );
});
