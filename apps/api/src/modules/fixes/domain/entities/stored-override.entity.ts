import type { FixEntityKind, FixField } from '../constants/fix.constants';
import type { DetachReasonType, OverrideStateType } from '../constants/override.constants';

import type { EpisodeFixField } from './anchored-row.entity';
import type { EpisodeAddress } from './episode-address.entity';
import type { EpisodeAnchor } from './episode-anchor.entity';

interface OverrideContent {
  id: string;
  mediaItemId: string;
  state: OverrideStateType;
  value: string | null;
  sourceValue: string | null;
  sourceChangedAt: Date | null;
  detachedAt: Date | null;
  detachedReason: DetachReasonType | null;
  headSeq: number;
}

export interface MediaTextOverride extends OverrideContent {
  entityKind: typeof FixEntityKind.MEDIA;
  field: typeof FixField.MEDIA_TITLE | typeof FixField.MEDIA_OVERVIEW;
  address: null;
  anchor: null;
}

export interface EpisodeTextOverride extends OverrideContent {
  entityKind: typeof FixEntityKind.EPISODE;
  field: EpisodeFixField;
  address: EpisodeAddress;
  anchor: EpisodeAnchor;
}

export type StoredOverride = MediaTextOverride | EpisodeTextOverride;
