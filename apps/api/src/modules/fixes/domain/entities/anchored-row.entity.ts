import type { FixField } from '../constants/fix.constants';
import type { OverrideState } from '../constants/override.constants';

import type { EpisodeAddress } from './episode-address.entity';
import type { EpisodeAnchor } from './episode-anchor.entity';

export type EpisodeFixField = typeof FixField.EPISODE_TITLE | typeof FixField.EPISODE_OVERVIEW;

interface AnchoredRow {
  id: string;
  field: EpisodeFixField;
  address: EpisodeAddress;
  anchor: EpisodeAnchor;
}

export interface EpisodeOverride extends AnchoredRow {
  state:
    typeof OverrideState.ACTIVE | typeof OverrideState.RELEASED | typeof OverrideState.DETACHED;
}

export interface OpenEpisodeFix extends AnchoredRow {
  authorId: string | null;
}
