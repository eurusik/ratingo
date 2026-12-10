'use client';

import { memo } from 'react';
import { PosterTile, type PosterLoadPriority } from '@/entities/media';
import { SaveButton } from '@/features/save-to-library';
import type { CreditTile } from '../model/person-credits';
import { MissingCreditTile } from './missing-credit-tile';

interface CreditPosterTileProps {
  tile: CreditTile;
  loadPriority?: PosterLoadPriority;
  isCompact?: boolean;
}

export const CreditPosterTile = memo(function CreditPosterTile({
  tile,
  loadPriority,
  isCompact,
}: CreditPosterTileProps) {
  if (tile.kind === 'missing') {
    return (
      <MissingCreditTile
        type={tile.credit.mediaType}
        title={tile.title}
        posterUrl={tile.credit.poster?.small}
        posterSize="grid"
        loadPriority={loadPriority}
      />
    );
  }
  return (
    <PosterTile
      media={tile.media}
      loadPriority={loadPriority}
      isCompact={isCompact}
      actions={<SaveButton media={tile.media} tone="overlay" />}
    />
  );
});
