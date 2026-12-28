import { FixField } from '../constants/fix.constants';
import { OverrideState } from '../constants/override.constants';
import type { StoredOverride } from '../entities/stored-override.entity';

import { divertOverridden, type TextChange } from './divert-overridden.policy';
import { readSourceText } from './source-text.policy';

type EpisodeTextField = 'title' | 'overview';

export interface DivertedEpisodeTexts {
  next: Record<EpisodeTextField, string | null>;
  overrides: StoredOverride[];
  sourceChangedIds: string[];
}

const TEXT_FIELD_BY_FIX_FIELD: Readonly<Partial<Record<string, EpisodeTextField>>> = {
  [FixField.EPISODE_TITLE]: 'title',
  [FixField.EPISODE_OVERVIEW]: 'overview',
};

export function divertEpisodeTexts(
  change: TextChange<EpisodeTextField>,
  overridesOfEpisode: readonly StoredOverride[],
  now: Date,
): DivertedEpisodeTexts {
  const ours: Partial<Record<EpisodeTextField, string>> = {};
  for (const { field, state, value } of overridesOfEpisode) {
    const textField = TEXT_FIELD_BY_FIX_FIELD[field];
    if (textField && state === OverrideState.ACTIVE && value !== null) ours[textField] = value;
  }
  const { next, sourceValues } = divertOverridden(change, ours);

  const diverted: DivertedEpisodeTexts = { next, overrides: [], sourceChangedIds: [] };
  for (const override of overridesOfEpisode) {
    const textField = TEXT_FIELD_BY_FIX_FIELD[override.field];
    const incoming = textField && sourceValues[textField];
    if (incoming === undefined || override.value === null) continue;
    const report = readSourceText({ ...override, value: override.value }, incoming);
    if (!report.isChanged) continue;
    diverted.overrides.push({
      ...override,
      sourceValue: report.sourceValue,
      sourceChangedAt: report.isNoteworthy ? now : override.sourceChangedAt,
    });
    if (report.isNoteworthy) diverted.sourceChangedIds.push(override.id);
  }
  return diverted;
}
