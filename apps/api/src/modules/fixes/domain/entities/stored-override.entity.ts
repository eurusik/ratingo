import type {
  FixEntityKind,
  FixFieldType,
  ListItemFixField,
  StillFixField,
  TrailerFixField,
} from '../constants/fix.constants';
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

export type MediaFixField = Exclude<FixFieldType, EpisodeFixField | ListItemFixField>;

export interface MediaTextOverride extends OverrideContent {
  entityKind: typeof FixEntityKind.MEDIA;
  field: MediaFixField;
  address: null;
  anchor: null;
  itemKey?: undefined;
}

export interface EpisodeTextOverride extends OverrideContent {
  entityKind: typeof FixEntityKind.EPISODE;
  field: EpisodeFixField;
  address: EpisodeAddress;
  anchor: EpisodeAnchor;
  itemKey?: undefined;
}

export interface ListItemOverride<
  Field extends ListItemFixField = ListItemFixField,
> extends OverrideContent {
  entityKind: typeof FixEntityKind.MEDIA;
  field: Field;
  address: null;
  anchor: null;
  itemKey: string;
}

export type TrailerOverride = ListItemOverride<TrailerFixField>;
export type StillOverride = ListItemOverride<StillFixField>;

export type StoredOverride =
  MediaTextOverride | EpisodeTextOverride | TrailerOverride | StillOverride;
