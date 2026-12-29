import { utcDateFromDayId } from '@/common/utils/date.util';

import { FixEntityKind, FixField } from '../constants/fix.constants';
import { OverrideState } from '../constants/override.constants';
import { indexCatalogTexts } from '../entities/catalog-text.entity';
import type { SourceEpisode } from '../entities/episode-anchor.entity';
import type { EpisodeTextOverride } from '../entities/stored-override.entity';

import { healDriftedTexts } from './drift.policy';

const NOW = utcDateFromDayId('20261228');
const HERE = { seasonNumber: 1, episodeNumber: 4 };
const FIELD = FixField.EPISODE_OVERVIEW;
const HONEYDEW: SourceEpisode = { ...HERE, originalTitle: 'Honeydew', airDay: null };

const override: EpisodeTextOverride = {
  id: 'ours',
  mediaItemId: 'media',
  entityKind: FixEntityKind.EPISODE,
  field: FIELD,
  address: HERE,
  anchor: { originalTitle: 'Honeydew', titleIsUnique: true, airDay: null, seasonSize: 1 },
  state: OverrideState.ACTIVE,
  value: 'Наше',
  sourceValue: 'Source',
  sourceChangedAt: null,
  detachedAt: null,
  detachedReason: null,
  headSeq: 1,
};

function heal(
  text: string | null,
  episodes = [HONEYDEW],
  over: Partial<EpisodeTextOverride> = {},
): ReturnType<typeof healDriftedTexts> {
  const texts = indexCatalogTexts([{ field: FIELD, address: HERE, text }]);
  return healDriftedTexts([{ ...override, ...over }], texts, episodes, NOW);
}

describe('healDriftedTexts', () => {
  it('leaves texts that are in place', () => {
    expect(heal('Наше')).toMatchObject({ overrides: [], written: [], leftForSync: 0 });
  });

  it('puts ours back and remembers what was written', () => {
    expect(heal('New')).toMatchObject({
      overrides: [{ sourceValue: 'New', sourceChangedAt: null }],
      written: [{ field: FIELD, address: HERE, text: 'Наше' }],
      sourceChangedIds: [],
    });
    expect(heal('Новий опис')).toMatchObject({
      overrides: [{ sourceChangedAt: NOW }],
      sourceChangedIds: ['ours'],
    });
  });

  it.each([
    ['another episode is there', [{ ...HONEYDEW, originalTitle: 'Special' }]],
    ['the episode has another number', [{ ...HONEYDEW, episodeNumber: 5 }]],
  ])('leaves it to the next sync when %s', (_, episodes) => {
    expect(heal('New', episodes)).toMatchObject({ overrides: [], written: [], leftForSync: 1 });
  });

  it('does not touch a hidden text', () => {
    expect(heal('New', [HONEYDEW], { state: OverrideState.DETACHED })).toMatchObject({
      written: [],
      leftForSync: 0,
    });
  });
});
