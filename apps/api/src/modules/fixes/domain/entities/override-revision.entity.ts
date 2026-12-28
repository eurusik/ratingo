import type { RevisionOriginType, ValueOriginType } from '../constants/override.constants';

import type { TextPlace } from './catalog-text.entity';

export interface OverrideRevision extends TextPlace {
  overrideId: string;
  mediaItemId: string;
  seq: number;
  valueBefore: string | null;
  beforeOrigin: ValueOriginType;
  valueAfter: string | null;
  sourceValue: string | null;
  origin: RevisionOriginType;
  actorId: string | null;
}
