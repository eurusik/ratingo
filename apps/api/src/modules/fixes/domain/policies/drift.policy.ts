import { OverrideState } from '../constants/override.constants';
import type { CatalogText, CatalogTexts } from '../entities/catalog-text.entity';
import { toPlaceKey } from '../entities/catalog-text.entity';
import type { SourceEpisode } from '../entities/episode-anchor.entity';
import type { StoredOverride } from '../entities/stored-override.entity';

import { checkAnchor, isStillHere } from './episode-anchor.policy';
import { readSourceText } from './source-text.policy';

export interface HealedDrift {
  overrides: StoredOverride[];
  written: CatalogText[];
  sourceChangedIds: string[];
  leftForSync: number;
}

export function healDriftedTexts(
  overrides: readonly StoredOverride[],
  texts: CatalogTexts,
  episodes: readonly SourceEpisode[],
  now: Date,
): HealedDrift {
  const healed: HealedDrift = { overrides: [], written: [], sourceChangedIds: [], leftForSync: 0 };
  for (const override of overrides) {
    const stored = texts.get(toPlaceKey(override));
    const { state, value, field, address } = override;
    if (state !== OverrideState.ACTIVE || value === null || stored?.text === value) continue;
    if (!stored || !isOnSameEpisode(override, episodes)) {
      healed.leftForSync += 1;
      continue;
    }
    const { sourceValue, isNoteworthy } = readSourceText({ ...override, value }, stored.text);
    if (isNoteworthy) healed.sourceChangedIds.push(override.id);
    healed.overrides.push({
      ...override,
      sourceValue,
      sourceChangedAt: isNoteworthy ? now : override.sourceChangedAt,
    });
    healed.written.push({ field, address, text: value });
  }
  return healed;
}

function isOnSameEpisode(override: StoredOverride, episodes: readonly SourceEpisode[]): boolean {
  if (override.address === null) return true;
  const { verdict } = checkAnchor(override.anchor, override.address, {
    episodes,
    previousEpisodes: episodes,
  });
  return isStillHere(verdict);
}
